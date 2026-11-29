import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { customerOrder, productVariant } from "@/server/db/schema";
import { addCatalog, addProduct, type ProductRow } from "@/server/db/seed/loaders";
import { addToCart } from "@/server/modules/cart/cart";
import { TEST_CARDS } from "@/server/modules/checkout/payment";
import { type CheckoutInput, placeOrder } from "@/server/modules/checkout/place-order";
import {
  CANCELLED_BY_CUSTOMER,
  cancelOwnOrder,
  getOwnOrder,
  listOwnOrders,
} from "@/server/modules/orders/customer-orders";
import { createAccount } from "./helpers";

let ball: ProductRow;
let shopper: { accountId: number; roleCode: "CUSTOMER" };

const delivery: CheckoutInput = {
  addressId: null,
  delivery: { street: "Hamra Street 12", city: "Beirut", phone: "+961 70 123 456", notes: "" },
  saveAddress: false,
  method: "COD",
};

const stock = async () =>
  (await db.select().from(productVariant).where(eq(productVariant.variantId, ball.variants[0].variantId)))[0]
    .stockQuantity;

async function order(quantity = 2, input: Partial<CheckoutInput> = {}) {
  await addToCart(shopper.accountId, ball.variants[0].variantId, quantity);
  const result = await placeOrder(shopper, { ...delivery, ...input });
  if (!result.ok) throw new Error(result.error ?? "order failed");
  return (await getOwnOrder(shopper.accountId, result.orderNumber))!;
}

beforeAll(async () => {
  const catalog = await addCatalog(["Equipment"], ["Football"]);
  ball = await addProduct(
    { name: "Match ball", category: "Equipment", sport: "Football", price: "25.00", variants: [["5", "White", 50]] },
    catalog,
    "OBL",
  );
});

beforeEach(async () => {
  shopper = { accountId: (await createAccount()).accountId, roleCode: "CUSTOMER" };
});

describe("FR-CUS-31 to 34 order history", () => {
  it("lists only the customer's own orders, newest first, with number, date, total and status", async () => {
    const first = await order(1);
    const second = await order(2);
    const someoneElse = await createAccount();

    const rows = await listOwnOrders(shopper.accountId);
    expect(rows.map((r) => r.orderNumber)).toEqual([second.orderNumber, first.orderNumber]);
    expect(rows[0]).toMatchObject({ totalAmount: "50.00", statusCode: "PENDING", status: "Pending", items: 2 });
    expect(await listOwnOrders(someoneElse.accountId)).toEqual([]);
    expect(await getOwnOrder(someoneElse.accountId, first.orderNumber)).toBeNull();
  });

  it("shows the items, delivery, payment and status history of an order (FR-CUS-32, FR-CUS-50)", async () => {
    const placed = await order(3);
    expect(placed.items).toMatchObject([{ name: "Match ball", quantity: 3, unitPrice: "25.00" }]);
    expect(placed.deliveryCity).toBe("Beirut");
    expect(placed.payment?.method).toBe("COD");
    expect(placed.history.map((h) => h.status)).toEqual(["Pending"]);
    expect(placed.cancelReason).toBeNull();
  });
});

describe("FR-CUS-51 to 55 cancelling", () => {
  it("cancels a Pending order, returns the stock and records the reason", async () => {
    const before = await stock();
    const placed = await order(2);
    expect(await stock()).toBe(before - 2);

    expect(await cancelOwnOrder(shopper, placed.orderNumber, placed.updatedAt.toISOString())).toEqual({ ok: true });

    const after = (await getOwnOrder(shopper.accountId, placed.orderNumber))!;
    expect(after.statusCode).toBe("CANCELLED");
    expect(after.cancelReason).toBe(CANCELLED_BY_CUSTOMER);
    expect(after.history.map((h) => h.status)).toEqual(["Pending", "Cancelled"]);
    expect(await stock()).toBe(before);
  });

  it("refunds an order paid by card when it is cancelled", async () => {
    const placed = await order(1, {
      method: "ONLINE_SIM",
      card: { name: "Lea", number: TEST_CARDS.approved, expiry: "12/40", cvc: "123" },
    });
    expect(placed.payment?.status).toBe("PAID");
    await cancelOwnOrder(shopper, placed.orderNumber, placed.updatedAt.toISOString());
    expect((await getOwnOrder(shopper.accountId, placed.orderNumber))?.payment?.status).toBe("REFUNDED");
  });

  it("refuses an order that is no longer Pending and tells the customer to contact the store (FR-CUS-54)", async () => {
    const placed = await order(1);
    await db.update(customerOrder).set({ statusCode: "PROCESSING" }).where(eq(customerOrder.orderId, placed.orderId));
    const fresh = (await getOwnOrder(shopper.accountId, placed.orderNumber))!;

    const result = await cancelOwnOrder(shopper, placed.orderNumber, fresh.updatedAt.toISOString());
    expect(result).toMatchObject({ ok: false, reason: "not-pending", status: "PROCESSING" });
    expect(!result.ok && "message" in result && result.message).toContain("contact the store");
  });

  it("does not cancel when someone changed the order since the customer opened it (FR-CUS-53)", async () => {
    const before = await stock();
    const placed = await order(1);
    const seenAt = placed.updatedAt.toISOString();
    // An employee moves it on while the customer still has the old page open.
    await db
      .update(customerOrder)
      .set({ statusCode: "PROCESSING", updatedAt: new Date(placed.updatedAt.getTime() + 1000) })
      .where(eq(customerOrder.orderId, placed.orderId));

    expect(await cancelOwnOrder(shopper, placed.orderNumber, seenAt)).toMatchObject({
      ok: false,
      reason: "changed",
      status: "PROCESSING",
    });
    expect(await stock()).toBe(before - 1);
  });

  it("cannot cancel another customer's order", async () => {
    const placed = await order(1);
    const other = await createAccount();
    expect(
      await cancelOwnOrder(
        { accountId: other.accountId, roleCode: "CUSTOMER" },
        placed.orderNumber,
        placed.updatedAt.toISOString(),
      ),
    ).toEqual({ ok: false, reason: "not-found" });
    expect((await getOwnOrder(shopper.accountId, placed.orderNumber))?.statusCode).toBe("PENDING");
  });
});
