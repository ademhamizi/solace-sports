import { eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import OrderDetailsPage from "@/app/office/orders/[orderId]/page";
import { db } from "@/server/db";
import { customerOrder, orderItem, orderStatusHistory, payment, productVariant } from "@/server/db/schema";
import { getStaffOrderDetails, listStaffOrders } from "@/server/modules/orders/queries";
import { createOrder, createProduct } from "./fixtures";
import { createAccount } from "./helpers";

vi.mock("@/server/auth/current", () => ({
  requirePermission: vi.fn().mockResolvedValue({}),
  can: () => true,
}));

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
      history: [],
      payments: [],
    });
    expect(await getStaffOrderDetails(2_147_483_647)).toBeNull();
  });

  it.each([
    { status: "DELIVERED", method: "COD", paymentStatus: "PAID", note: null },
    { status: "CANCELLED", method: "ONLINE_SIM", paymentStatus: "REFUNDED", note: "Customer requested cancellation" },
  ] as const)(
    "retrieves and displays history and payment for $status orders without fulfillment actions",
    async (example) => {
      const customer = await createAccount({ fullName: "Order Customer" });
      const staff = await createAccount({ role: "EMPLOYEE", fullName: "Order Employee" });
      const { orderId, totalAmount } = await createOrder(customer.accountId, example.status);
      const first = new Date("2026-04-01T08:00:00Z");
      const tied = new Date("2026-04-01T09:00:00Z");
      const [processed, completed, placed] = await db
        .insert(orderStatusHistory)
        .values([
          { orderId, statusCode: "PROCESSING", changedAt: tied, changedBy: staff.accountId },
          { orderId, statusCode: example.status, changedAt: tied, changedBy: staff.accountId, note: example.note },
          { orderId, statusCode: "PENDING", changedAt: first, changedBy: customer.accountId },
        ])
        .returning();
      const [record] = await db
        .insert(payment)
        .values({ orderId, method: example.method, status: example.paymentStatus, amount: totalAmount })
        .returning();

      const details = await getStaffOrderDetails(orderId);
      expect(details?.history).toEqual([
        {
          historyId: placed.historyId,
          statusCode: "PENDING",
          status: "Pending",
          changedAt: first,
          actorName: "Order Customer",
          note: null,
        },
        {
          historyId: processed.historyId,
          statusCode: "PROCESSING",
          status: "Processing",
          changedAt: tied,
          actorName: "Order Employee",
          note: null,
        },
        {
          historyId: completed.historyId,
          statusCode: example.status,
          status: example.status === "DELIVERED" ? "Delivered" : "Cancelled",
          changedAt: tied,
          actorName: "Order Employee",
          note: example.note,
        },
      ]);
      expect(details?.payments).toEqual([
        { paymentId: record.paymentId, method: example.method, status: example.paymentStatus },
      ]);

      const html = renderToStaticMarkup(
        await OrderDetailsPage({
          params: Promise.resolve({ orderId: String(orderId) }),
          searchParams: Promise.resolve({}),
        }),
      );
      expect(html).toContain("Order history");
      expect(html).toContain("Order Employee");
      expect(html).toContain(first.toISOString());
      expect(html).toContain("Payment information");
      expect(html).toContain(example.method);
      expect(html).toContain(example.paymentStatus);
      if (example.note) expect(html.indexOf(example.note)).toBeGreaterThan(html.indexOf("Order history"));
      expect(html).not.toContain("Order actions");
      expect(html).not.toContain("Cancel order");
      expect(html).not.toContain("Mark delivered");
    },
  );
});
