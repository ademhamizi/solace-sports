import { randomInt } from "node:crypto";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { db, withActor, type Actor } from "@/server/db";
import {
  address,
  cart,
  cartItem,
  customerOrder,
  orderItem,
  orderStatusHistory,
  payment,
  productVariant,
} from "@/server/db/schema";
import { getCart } from "@/server/modules/cart/cart";
import type { PaymentMethod } from "@/server/db/schema";
import {
  type Authorization,
  authorize,
  authorizeWhish,
  type CardErrors,
  type CardInput,
  checkCard,
  checkWhish,
  type WhishErrors,
  type WhishInput,
} from "./payment";

export type DeliveryInput = { street: string; city: string; phone: string; notes: string };
export type CheckoutInput = {
  /** A saved address, or null for the new one in `delivery`. */
  addressId: number | null;
  delivery: DeliveryInput;
  saveAddress: boolean;
  method: PaymentMethod;
  card?: CardInput;
  whish?: WhishInput;
};

type FieldErrors = Partial<Record<"street" | "city" | "phone" | "notes" | "addressId" | "method", string>> &
  CardErrors &
  WhishErrors;
export type CheckoutResult =
  { ok: true; orderNumber: string } | { ok: false; error?: string; fieldErrors?: FieldErrors };

/** Lebanese and international numbers: digits, spaces, dashes, brackets and a leading +. */
const PHONE = /^\+?[\d\s()-]{7,20}$/;

/** FR-CUS-26: street, city and phone are required. */
export function checkDelivery(delivery: DeliveryInput): FieldErrors {
  const errors: FieldErrors = {};
  if (!delivery.street.trim()) errors.street = "Enter the street and building.";
  else if (delivery.street.length > 200) errors.street = "Keep the street under 200 characters.";
  if (!delivery.city.trim()) errors.city = "Enter the city.";
  else if (delivery.city.length > 100) errors.city = "Keep the city under 100 characters.";
  if (!delivery.phone.trim()) errors.phone = "Enter a phone number for the delivery.";
  else if (!PHONE.test(delivery.phone.trim())) errors.phone = "Enter a valid phone number.";
  if (delivery.notes.length > 300) errors.notes = "Keep the notes under 300 characters.";
  return errors;
}

export async function savedAddresses(customerId: number) {
  return db
    .select()
    .from(address)
    .where(eq(address.customerId, customerId))
    .orderBy(sql`${address.isDefault} desc`, address.addressId);
}

const newOrderNumber = () => `SOL-${String(new Date().getFullYear()).slice(-2)}${randomInt(10_000_000, 100_000_000)}`;

/**
 * Places the customer's cart as an order (FR-CUS-24 to FR-CUS-30, FR-CUS-46, FR-CUS-47).
 * Stock is checked again, reduced and the order saved in one transaction (FR-SYS-09),
 * so nothing is saved partly and the last unit is never sold twice.
 */
export async function placeOrder(actor: Actor, input: CheckoutInput): Promise<CheckoutResult> {
  const customerId = actor.accountId;

  // Where to deliver: a saved address of this customer, or the one just typed in.
  let delivery: DeliveryInput;
  if (input.addressId !== null) {
    const [saved] = await db
      .select()
      .from(address)
      .where(and(eq(address.addressId, input.addressId), eq(address.customerId, customerId)));
    if (!saved) return { ok: false, fieldErrors: { addressId: "Choose one of your saved addresses." } };
    delivery = { street: saved.street, city: saved.city, phone: saved.phone ?? "", notes: saved.notes ?? "" };
    if (!delivery.phone) {
      return { ok: false, fieldErrors: { addressId: "This address has no phone number. Enter a new address." } };
    }
  } else {
    delivery = {
      street: input.delivery.street.trim(),
      city: input.delivery.city.trim(),
      phone: input.delivery.phone.trim(),
      notes: input.delivery.notes.trim(),
    };
    const errors = checkDelivery(delivery);
    if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  }

  if (input.method === "ONLINE_SIM") {
    if (!input.card) return { ok: false, fieldErrors: { cardNumber: "Enter your card details." } };
    const errors = checkCard(input.card);
    if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  }
  if (input.method === "WHISH_SIM") {
    if (!input.whish) return { ok: false, fieldErrors: { whishPhone: "Enter your Whish number." } };
    const errors = checkWhish(input.whish);
    if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  }

  return withActor(actor, async (tx) => {
    const current = await getCart(customerId, tx);
    if (current.items.length === 0) return { ok: false, error: "Your cart is empty." } as const;

    // Lock the rows so two customers cannot both buy the last unit, then check again.
    const ids = current.items.map((item) => item.variantId);
    const locked = await tx
      .select({ variantId: productVariant.variantId, stock: productVariant.stockQuantity })
      .from(productVariant)
      .where(inArray(productVariant.variantId, ids))
      .for("update");
    const stockOf = new Map(locked.map((row) => [row.variantId, row.stock]));
    const unavailable = current.items.filter(
      (item) => !item.onSale || (stockOf.get(item.variantId) ?? 0) < item.quantity,
    );
    if (unavailable.length) {
      const names = unavailable.map((item) => `${item.name} (${item.size}, ${item.color})`).join(", ");
      return {
        ok: false,
        error: `No longer available in the quantity in your cart: ${names}. Update your cart and try again.`,
      } as const;
    }

    const orderNumber = newOrderNumber();
    const total = current.total;

    let paid: Authorization | null = null;
    if (input.method === "ONLINE_SIM") paid = await authorize(orderNumber, total, input.card!);
    if (input.method === "WHISH_SIM") paid = await authorizeWhish(orderNumber, total, input.whish!);
    const what = input.method === "WHISH_SIM" ? "Whish payment" : "card";
    if (paid?.result === "DECLINED") {
      return {
        ok: false,
        error: `Your ${what} was declined. No money was taken. Try another way to pay, or pay on delivery.`,
      } as const;
    }
    if (paid?.result === "ERROR") {
      return {
        ok: false,
        error: "The payment could not be processed. No money was taken. Please try again.",
      } as const;
    }

    const [created] = await tx
      .insert(customerOrder)
      .values({
        orderNumber,
        customerId,
        totalAmount: total,
        deliveryStreet: delivery.street,
        deliveryCity: delivery.city,
        deliveryPhone: delivery.phone,
        deliveryNotes: delivery.notes || null,
      })
      .returning({ orderId: customerOrder.orderId });

    await tx.insert(orderItem).values(
      current.items.map((item) => ({
        orderId: created.orderId,
        variantId: item.variantId,
        quantity: item.quantity,
        unitPrice: item.price,
      })),
    );

    for (const item of current.items) {
      const updated = await tx
        .update(productVariant)
        .set({ stockQuantity: sql`${productVariant.stockQuantity} - ${item.quantity}` })
        .where(and(eq(productVariant.variantId, item.variantId), gte(productVariant.stockQuantity, item.quantity)))
        .returning({ variantId: productVariant.variantId });
      if (updated.length === 0) throw new Error(`Stock changed during checkout for variant ${item.variantId}`);
    }

    await tx.insert(orderStatusHistory).values({
      orderId: created.orderId,
      statusCode: "PENDING",
      changedBy: customerId,
      note: "Order placed",
    });

    await tx.insert(payment).values({
      orderId: created.orderId,
      method: input.method,
      status: paid ? "PAID" : "PENDING",
      amount: total,
      transactionRef: paid?.reference ?? null,
      cardLast4: paid?.last4 ?? null,
    });

    if (input.addressId === null && input.saveAddress) {
      const [{ count }] = await tx
        .select({ count: sql<number>`count(*)`.mapWith(Number) })
        .from(address)
        .where(eq(address.customerId, customerId));
      await tx
        .insert(address)
        .values({ customerId, ...delivery, notes: delivery.notes || null, isDefault: count === 0 });
    }

    const [own] = await tx.select({ cartId: cart.cartId }).from(cart).where(eq(cart.customerId, customerId));
    if (own) await tx.delete(cartItem).where(eq(cartItem.cartId, own.cartId));

    return { ok: true, orderNumber } as const;
  });
}
