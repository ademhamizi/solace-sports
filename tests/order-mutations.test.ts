import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { customerOrder, orderItem, orderStatusHistory, payment, productVariant } from "@/server/db/schema";
import { changeOrderStatus } from "@/server/modules/orders/mutations";
import { createOrder, createProduct } from "./fixtures";
import { auditFor, createAccount } from "./helpers";

async function setupOrder() {
  const staff = await createAccount({ role: "EMPLOYEE" });
  const customer = await createAccount();
  return { staff, order: await createOrder(customer.accountId) };
}

function historyFor(orderId: number) {
  return db
    .select()
    .from(orderStatusHistory)
    .where(eq(orderStatusHistory.orderId, orderId))
    .orderBy(orderStatusHistory.historyId);
}

async function stockFor(variantId: number) {
  const [variant] = await db.select().from(productVariant).where(eq(productVariant.variantId, variantId));
  return variant.stockQuantity;
}

describe("Staff order mutations", () => {
  it("requires sequential advancement and collects COD only on delivery", async () => {
    const { staff, order } = await setupOrder();
    const { orderId } = order;
    const [cod] = await db
      .insert(payment)
      .values({ orderId, method: "COD", amount: order.totalAmount, updatedAt: new Date(0) })
      .returning();

    expect(await changeOrderStatus(staff, { orderId, expectedStatus: "PENDING", status: "SHIPPED" })).toHaveProperty(
      "error",
    );
    expect(await changeOrderStatus(staff, { orderId, expectedStatus: "PENDING", status: "PROCESSING" })).toHaveProperty(
      "notice",
    );
    expect(await changeOrderStatus(staff, { orderId, expectedStatus: "PENDING", status: "PROCESSING" })).toHaveProperty(
      "error",
    );
    expect(await changeOrderStatus(staff, { orderId, expectedStatus: "PROCESSING", status: "PENDING" })).toHaveProperty(
      "error",
    );
    expect(await changeOrderStatus(staff, { orderId, expectedStatus: "PROCESSING", status: "SHIPPED" })).toHaveProperty(
      "notice",
    );
    expect(await db.select().from(payment).where(eq(payment.paymentId, cod.paymentId))).toMatchObject([
      { status: "PENDING", updatedAt: cod.updatedAt },
    ]);

    expect(await changeOrderStatus(staff, { orderId, expectedStatus: "SHIPPED", status: "DELIVERED" })).toHaveProperty(
      "notice",
    );
    expect(
      await changeOrderStatus(staff, {
        orderId,
        expectedStatus: "DELIVERED",
        status: "CANCELLED",
        reason: "Late request",
      }),
    ).toHaveProperty("error");
    const [collected] = await db.select().from(payment).where(eq(payment.paymentId, cod.paymentId));
    expect(collected.status).toBe("PAID");
    expect(collected.updatedAt.getTime()).toBeGreaterThan(cod.updatedAt.getTime());
    expect(await historyFor(orderId)).toMatchObject(
      ["PROCESSING", "SHIPPED", "DELIVERED"].map((statusCode) => ({
        statusCode,
        changedBy: staff.accountId,
        note: null,
      })),
    );
    expect(await auditFor(staff.accountId, "ORDER_STATUS_CHANGED")).toHaveLength(3);
  });

  it("rejects missing and ambiguous payments and leaves an online payment unchanged", async () => {
    const {
      staff,
      order: { orderId, totalAmount },
    } = await setupOrder();
    await db.update(customerOrder).set({ statusCode: "SHIPPED" }).where(eq(customerOrder.orderId, orderId));
    const deliver = () => changeOrderStatus(staff, { orderId, expectedStatus: "SHIPPED", status: "DELIVERED" });
    expect(await deliver()).toHaveProperty("error");
    const [online, cod] = await db
      .insert(payment)
      .values([
        { orderId, method: "ONLINE_SIM", status: "PAID", amount: totalAmount, updatedAt: new Date(0) },
        { orderId, method: "COD", amount: totalAmount },
      ])
      .returning();
    expect(await deliver()).toHaveProperty("error");
    expect(await historyFor(orderId)).toHaveLength(0);
    await db.delete(payment).where(eq(payment.paymentId, cod.paymentId));

    expect(await deliver()).toHaveProperty("notice");
    expect(await db.select().from(payment).where(eq(payment.paymentId, online.paymentId))).toEqual([online]);
  });

  it.each(["PENDING", "PROCESSING", "SHIPPED"] as const)(
    "restores stock once when cancelling from %s",
    async (expectedStatus) => {
      const {
        staff,
        order: { orderId },
      } = await setupOrder();
      const first = await createProduct({ stock: 2 });
      const second = await createProduct({ stock: 7 });
      await db.update(customerOrder).set({ statusCode: expectedStatus }).where(eq(customerOrder.orderId, orderId));
      await db.insert(orderItem).values([
        { orderId, variantId: second.variantId, quantity: 3, unitPrice: "5.00" },
        { orderId, variantId: first.variantId, quantity: 1, unitPrice: "5.00" },
      ]);
      const cancel = (reason: string) =>
        changeOrderStatus(staff, { orderId, expectedStatus, status: "CANCELLED", reason });
      expect(await cancel("   ")).toHaveProperty("fieldErrors.reason");
      expect(await cancel("x".repeat(301))).toHaveProperty("fieldErrors.reason");
      const results = await Promise.all([
        cancel("  Customer requested cancellation  "),
        cancel("  Customer requested cancellation  "),
      ]);
      expect(results.filter((result) => result.notice)).toHaveLength(1);
      expect(await stockFor(first.variantId)).toBe(3);
      expect(await stockFor(second.variantId)).toBe(10);
      const history = await historyFor(orderId);
      expect(history).toHaveLength(1);
      expect(history[0]).toMatchObject({
        statusCode: "CANCELLED",
        changedBy: staff.accountId,
        note: "Customer requested cancellation",
      });
      expect(await auditFor(staff.accountId, "STOCK_CHANGED")).toHaveLength(2);
      expect(await auditFor(staff.accountId, "ORDER_STATUS_CHANGED")).toHaveLength(1);
    },
  );

  it("rolls back inventory and audit writes if a later variant update fails", async () => {
    const {
      staff,
      order: { orderId },
    } = await setupOrder();
    const first = await createProduct({ stock: 2 });
    const second = await createProduct({ stock: 2_147_483_647 });
    await db.insert(orderItem).values([
      { orderId, variantId: first.variantId, quantity: 1, unitPrice: "5.00" },
      { orderId, variantId: second.variantId, quantity: 1, unitPrice: "5.00" },
    ]);

    await expect(
      changeOrderStatus(staff, { orderId, expectedStatus: "PENDING", status: "CANCELLED", reason: "Customer request" }),
    ).rejects.toThrow();
    expect(await stockFor(first.variantId)).toBe(2);
    expect(await stockFor(second.variantId)).toBe(2_147_483_647);
    expect(await db.select().from(customerOrder).where(eq(customerOrder.orderId, orderId))).toMatchObject([
      { statusCode: "PENDING" },
    ]);
    expect(await historyFor(orderId)).toHaveLength(0);
    expect(await auditFor(staff.accountId)).toHaveLength(0);
  });
});
