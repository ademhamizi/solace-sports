import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { customerOrder, orderItem, productVariant } from "@/server/db/schema";
import { getStaffOrderDetails, listStaffOrders } from "@/server/modules/orders/queries";
import { createOrder, createProduct } from "./fixtures";
import { createAccount } from "./helpers";

describe("Staff orders", () => {
  it("combines filters across Beirut day boundaries and sorts pending orders first with a stable tie-breaker", async () => {
    const { accountId } = await createAccount({ fullName: "Rana A_%" });
    const other = await createAccount({ fullName: "Rana Abc" });
    const rows = [
      { orderNumber: "ORD-BEFORE", statusCode: "PENDING", orderDate: new Date("2026-03-28T21:59:59Z") },
      { orderNumber: "ORD-PENDING-1", statusCode: "PENDING", orderDate: new Date("2026-03-28T22:00:00Z") },
      { orderNumber: "ORD-PENDING-2", statusCode: "PENDING", orderDate: new Date("2026-03-28T22:00:00Z") },
      { orderNumber: "ORD-DELIVERED", statusCode: "DELIVERED", orderDate: new Date("2026-03-29T20:59:59Z") },
      { orderNumber: "ORD-AFTER", statusCode: "PENDING", orderDate: new Date("2026-03-29T21:00:00Z") },
      {
        orderNumber: "ORD-OTHER",
        statusCode: "PENDING",
        orderDate: new Date("2026-03-29T20:00:00Z"),
        customerId: other.accountId,
      },
    ] as const;
    await db.insert(customerOrder).values(
      rows.map((row) => ({
        customerId: accountId,
        totalAmount: "50.00",
        deliveryStreet: "Hamra St",
        deliveryCity: "Beirut",
        deliveryPhone: "+961 1 000 000",
        ...row,
      })),
    );

    const dates = { from: "2026-03-29", to: "2026-03-29" };
    const result = await listStaffOrders({ ...dates, q: "rana a_%" });
    expect(result.rows.map((row) => row.orderNumber)).toEqual(["ORD-PENDING-2", "ORD-PENDING-1", "ORD-DELIVERED"]);
    const filtered = await listStaffOrders({ ...dates, status: "PENDING", q: "ord-pending-1" });
    expect(filtered.rows.map((row) => row.orderNumber)).toEqual(["ORD-PENDING-1"]);
  });

  it("returns stored order data alongside the variant's current stock", async () => {
    const { accountId } = await createAccount();
    const order = await createOrder(accountId);
    const { variantId } = await createProduct({ price: "100.00", stock: 10 });
    await db.insert(orderItem).values({ orderId: order.orderId, variantId, quantity: 2, unitPrice: "25.00" });
    await db
      .update(productVariant)
      .set({ stockQuantity: 3, isActive: false })
      .where(eq(productVariant.variantId, variantId));

    expect(await getStaffOrderDetails(order.orderId)).toMatchObject({
      deliveryStreet: order.deliveryStreet,
      deliveryCity: order.deliveryCity,
      deliveryPhone: order.deliveryPhone,
      items: [{ variantId, quantity: 2, unitPrice: "25.00", stockQuantity: 3 }],
    });
    expect(await getStaffOrderDetails(2_147_483_647)).toBeNull();
  });
});
