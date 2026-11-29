import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { address, customerOrder, orderItem, orderStatusHistory, payment, productVariant } from "@/server/db/schema";
import { addCatalog, addProduct, type ProductRow } from "@/server/db/seed/loaders";
import { addToCart, cartCount, getCart, removeFromCart, setCartQuantity } from "@/server/modules/cart/cart";
import { getProduct } from "@/server/modules/catalog/product";
import { checkCard, checkWhish, TEST_CARDS, TEST_WHISH_CODES } from "@/server/modules/checkout/payment";
import { type CheckoutInput, placeOrder } from "@/server/modules/checkout/place-order";
import { getOwnOrder } from "@/server/modules/orders/customer-orders";
import { createAccount } from "./helpers";

let shoes: ProductRow;
let ball: ProductRow;
let shopper: { accountId: number; roleCode: "CUSTOMER" };

const variant = (product: ProductRow, size: string, color?: string) =>
  product.variants.find((v) => v.size === size && (!color || v.color === color))!.variantId;

const stockOf = async (variantId: number) =>
  (await db.select().from(productVariant).where(eq(productVariant.variantId, variantId)))[0].stockQuantity;

const homeDelivery: CheckoutInput = {
  addressId: null,
  delivery: { street: "Hamra Street 12", city: "Beirut", phone: "+961 70 123 456", notes: "" },
  saveAddress: false,
  method: "COD",
};

const card = (number: string) => ({ name: "Lea Haddad", number, expiry: "12/40", cvc: "123" });

beforeAll(async () => {
  const catalog = await addCatalog(["Footwear", "Equipment"], ["Running", "Football"]);
  shoes = await addProduct(
    {
      name: "Running shoes",
      category: "Footwear",
      sport: "Running",
      price: "80.00",
      variants: [
        ["42", "Black", 3],
        ["43", "Black", 0],
        ["42", "White", 1],
      ],
    },
    catalog,
    "CRS",
  );
  ball = await addProduct(
    { name: "Football", category: "Equipment", sport: "Football", price: "25.00", variants: [["5", "White", 20]] },
    catalog,
    "CFB",
  );
});

beforeEach(async () => {
  const account = await createAccount();
  shopper = { accountId: account.accountId, roleCode: "CUSTOMER" };
});

describe("FR-CUS-14 to 16 product page", () => {
  it("lists every active size and colour with its stock", async () => {
    const item = await getProduct(shoes.productId);
    expect(item?.colors).toEqual(["Black", "White"]);
    expect(item?.sizes).toEqual(["42", "43"]);
    expect(item?.variants.find((v) => v.size === "43")?.stock).toBe(0);
  });

  it("refuses an out-of-stock size and a missing size or colour", async () => {
    expect(await addToCart(shopper.accountId, variant(shoes, "43"), 1)).toEqual({
      ok: false,
      error: "This size and colour is out of stock.",
    });
    expect((await addToCart(shopper.accountId, 999_999, 1)).ok).toBe(false);
    expect(await cartCount(shopper.accountId)).toBe(0);
  });
});

describe("FR-CUS-17 to 20 cart", () => {
  it("adds items, merges repeats and totals the cart", async () => {
    expect(await addToCart(shopper.accountId, variant(shoes, "42", "Black"), 1)).toEqual({ ok: true });
    expect(await addToCart(shopper.accountId, variant(shoes, "42", "Black"), 1)).toEqual({ ok: true });
    expect(await addToCart(shopper.accountId, variant(ball, "5"), 2)).toEqual({ ok: true });

    const cart = await getCart(shopper.accountId);
    expect(cart.items.map((i) => [i.name, i.quantity])).toEqual([
      ["Running shoes", 2],
      ["Football", 2],
    ]);
    expect(cart.total).toBe("210.00");
    expect(cart.count).toBe(4);
  });

  it("never lets the cart hold more than is in stock", async () => {
    const black42 = variant(shoes, "42", "Black");
    await addToCart(shopper.accountId, black42, 3);
    expect((await addToCart(shopper.accountId, black42, 1)).ok).toBe(false);
    expect((await setCartQuantity(shopper.accountId, black42, 4)).ok).toBe(false);
  });

  it("changes a quantity, removes an item and updates the total", async () => {
    await addToCart(shopper.accountId, variant(ball, "5"), 1);
    await setCartQuantity(shopper.accountId, variant(ball, "5"), 3);
    expect((await getCart(shopper.accountId)).total).toBe("75.00");

    await removeFromCart(shopper.accountId, variant(ball, "5"));
    expect((await getCart(shopper.accountId)).items).toEqual([]);
  });
});

describe("FR-CUS-24 to 30 checkout", () => {
  it("refuses an empty cart", async () => {
    expect(await placeOrder(shopper, homeDelivery)).toEqual({ ok: false, error: "Your cart is empty." });
  });

  it("asks for street, city and phone", async () => {
    await addToCart(shopper.accountId, variant(ball, "5"), 1);
    const result = await placeOrder(shopper, {
      ...homeDelivery,
      delivery: { street: " ", city: "", phone: "abc", notes: "" },
    });
    expect(result.ok).toBe(false);
    expect(!result.ok && Object.keys(result.fieldErrors ?? {})).toEqual(["street", "city", "phone"]);
  });

  it("places a cash-on-delivery order: Pending, stock reduced, cart emptied, history started", async () => {
    const white5 = variant(ball, "5");
    const before = await stockOf(white5);
    await addToCart(shopper.accountId, white5, 2);

    const result = await placeOrder(shopper, { ...homeDelivery, saveAddress: true });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.orderNumber).toMatch(/^SOL-\d{10}$/);

    const order = await getOwnOrder(shopper.accountId, result.orderNumber);
    expect(order).toMatchObject({ statusCode: "PENDING", totalAmount: "50.00", deliveryCity: "Beirut" });
    expect(order?.payment).toMatchObject({ method: "COD", status: "PENDING", cardLast4: null });
    expect(order?.items).toMatchObject([{ name: "Football", quantity: 2, unitPrice: "25.00" }]);

    expect(await stockOf(white5)).toBe(before - 2);
    expect(await cartCount(shopper.accountId)).toBe(0);
    const history = await db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, order!.orderId));
    expect(history.map((h) => h.statusCode)).toEqual(["PENDING"]);
    expect(await db.select().from(address).where(eq(address.customerId, shopper.accountId))).toHaveLength(1);
  });

  it("pays by simulated card and keeps only the last four digits", async () => {
    await addToCart(shopper.accountId, variant(ball, "5"), 1);
    const result = await placeOrder(shopper, {
      ...homeDelivery,
      method: "ONLINE_SIM",
      card: card(TEST_CARDS.approved),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const [order] = await db.select().from(customerOrder).where(eq(customerOrder.orderNumber, result.orderNumber));
    const [paid] = await db.select().from(payment).where(eq(payment.orderId, order.orderId));
    expect(paid).toMatchObject({ method: "ONLINE_SIM", status: "PAID", cardLast4: "4242" });
    expect(paid.transactionRef).toMatch(/^SIM-/);
    expect(JSON.stringify(paid)).not.toContain(TEST_CARDS.approved);
  });

  it("does not confirm the order when the card is declined or fails", async () => {
    const white5 = variant(ball, "5");
    const before = await stockOf(white5);
    await addToCart(shopper.accountId, white5, 1);

    for (const number of [TEST_CARDS.declined, TEST_CARDS.error]) {
      const result = await placeOrder(shopper, { ...homeDelivery, method: "ONLINE_SIM", card: card(number) });
      expect(result.ok).toBe(false);
    }
    expect(await stockOf(white5)).toBe(before);
    expect(await cartCount(shopper.accountId)).toBe(1);
    expect(await db.select().from(customerOrder).where(eq(customerOrder.customerId, shopper.accountId))).toEqual([]);
  });

  it("checks card details before paying", () => {
    expect(Object.keys(checkCard({ name: "", number: "1234", expiry: "13/20", cvc: "1" }))).toEqual([
      "cardName",
      "cardNumber",
      "cardExpiry",
      "cardCvc",
    ]);
    expect(checkCard(card(TEST_CARDS.approved))).toEqual({});
    expect(checkCard({ ...card(TEST_CARDS.approved), expiry: "01/20" }).cardExpiry).toBe("This card has expired.");
  });

  it("pays with the simulated Whish wallet and keeps only the last four digits of the number", async () => {
    await addToCart(shopper.accountId, variant(ball, "5"), 1);
    const result = await placeOrder(shopper, {
      ...homeDelivery,
      method: "WHISH_SIM",
      whish: { phone: "+961 70 123 456", code: "482913" },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const order = await getOwnOrder(shopper.accountId, result.orderNumber);
    expect(order?.payment).toMatchObject({ method: "WHISH_SIM", status: "PAID", cardLast4: "3456" });
    expect(order?.payment?.transactionRef).toMatch(/^WSH-/);
  });

  it("does not confirm the order when Whish declines or fails", async () => {
    const white5 = variant(ball, "5");
    const before = await stockOf(white5);
    await addToCart(shopper.accountId, white5, 1);

    for (const code of [TEST_WHISH_CODES.declined, TEST_WHISH_CODES.error]) {
      const result = await placeOrder(shopper, {
        ...homeDelivery,
        method: "WHISH_SIM",
        whish: { phone: "03123456", code },
      });
      expect(result.ok).toBe(false);
    }
    expect(await stockOf(white5)).toBe(before);
    expect(await db.select().from(customerOrder).where(eq(customerOrder.customerId, shopper.accountId))).toEqual([]);
  });

  it("accepts only Lebanese mobile numbers and 6-digit codes for Whish", () => {
    for (const phone of ["70 123 456", "+961 3 123 456", "03123456", "81-123-456", "961 76 123 456"]) {
      expect(checkWhish({ phone, code: "123456" }), phone).toEqual({});
    }
    expect(Object.keys(checkWhish({ phone: "01 234 567", code: "12a456" }))).toEqual(["whishPhone", "whishCode"]);
    expect(checkWhish({ phone: "70 123", code: "123456" }).whishPhone).toBeDefined();
  });
});

describe("FR-CUS-46 and 47 stock at confirmation (FR-SYS-09)", () => {
  it("refuses the order and names the item when someone else bought the last unit", async () => {
    const white42 = variant(shoes, "42", "White");
    const rival = await createAccount();
    await addToCart(shopper.accountId, white42, 1);
    await addToCart(rival.accountId, white42, 1);

    expect((await placeOrder({ accountId: rival.accountId, roleCode: "CUSTOMER" }, homeDelivery)).ok).toBe(true);
    const result = await placeOrder(shopper, homeDelivery);
    expect(result).toEqual({
      ok: false,
      error:
        "No longer available in the quantity in your cart: Running shoes (42, White). Update your cart and try again.",
    });
    expect(await stockOf(white42)).toBe(0);
    expect((await getCart(shopper.accountId)).ready).toBe(false);
  });

  it("saves nothing at all when one line cannot be bought", async () => {
    const orders = (await db.select().from(orderItem)).length;
    await addToCart(shopper.accountId, variant(ball, "5"), 1);
    await addToCart(shopper.accountId, variant(shoes, "42", "Black"), 1);
    await db
      .update(productVariant)
      .set({ stockQuantity: 0 })
      .where(eq(productVariant.variantId, variant(shoes, "42", "Black")));

    expect((await placeOrder(shopper, homeDelivery)).ok).toBe(false);
    expect((await db.select().from(orderItem)).length).toBe(orders);
  });
});

describe("FR-CUS-34 own orders only", () => {
  it("does not show one customer's order to another", async () => {
    await addToCart(shopper.accountId, variant(ball, "5"), 1);
    const result = await placeOrder(shopper, homeDelivery);
    if (!result.ok) throw new Error("order failed");

    const other = await createAccount();
    expect(await getOwnOrder(other.accountId, result.orderNumber)).toBeNull();
    expect(await getOwnOrder(shopper.accountId, result.orderNumber)).not.toBeNull();
  });
});
