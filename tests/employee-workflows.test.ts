import { and, eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import OrderDetails from "@/app/office/orders/[orderId]/page";
import { advanceOrderAction, cancelOrderAction, refundPaymentAction } from "@/app/office/orders/actions";
import Orders from "@/app/office/orders/page";
import Overview from "@/app/office/page";
import { adjustStockAction, sendLowStockAlertAction } from "@/app/office/stock/actions";
import Stock from "@/app/office/stock/page";
import { Permission } from "@/server/auth/permissions";
import { startSession } from "@/server/auth/sessions";
import { db } from "@/server/db";
import { customerOrder, orderItem, payment, staffPermission, stockAlert } from "@/server/db/schema";
import { countStockShortages, listStock } from "@/server/modules/inventory/queries";
import { getStaffOrderDetails } from "@/server/modules/orders/queries";
import { createOrder, createProduct } from "./fixtures";
import { auditFor, createAccount, meta } from "./helpers";

const request = vi.hoisted(() => ({ token: "" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: request.token }) }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  forbidden: () => {
    throw new Error("Forbidden");
  },
}));

async function signIn(accountId: number) {
  request.token = await startSession(accountId, meta);
}

const orderPage = (searchParams: Record<string, string> = {}) =>
  Orders({ params: Promise.resolve({}), searchParams: Promise.resolve(searchParams) }).then(renderToStaticMarkup);
const stockPage = (searchParams: Record<string, string> = {}) =>
  Stock({ params: Promise.resolve({}), searchParams: Promise.resolve(searchParams) }).then(renderToStaticMarkup);
const detailsPage = (orderId: number) =>
  OrderDetails({ params: Promise.resolve({ orderId: String(orderId) }), searchParams: Promise.resolve({}) }).then(
    renderToStaticMarkup,
  );

describe("Employee workflows through server actions and pages", () => {
  it("combines Orders filters, retains them across pages, and displays an empty result", async () => {
    const staff = await createAccount({ role: "EMPLOYEE" });
    const customer = await createAccount({ fullName: "Pagination Shopper" });
    await db.insert(customerOrder).values(
      Array.from({ length: 41 }, (_, index) => ({
        customerId: customer.accountId,
        orderNumber: `PAGE-${String(index).padStart(2, "0")}`,
        orderDate: new Date("2026-11-10T11:00:00Z"),
        totalAmount: "22.00",
        deliveryStreet: "Hamra St",
        deliveryCity: "Beirut",
        deliveryPhone: "+961 1 000 000",
      })),
    );
    await signIn(staff.accountId);
    const filters = { q: "Pagination Shopper", status: "PENDING", from: "2026-11-10", to: "2026-11-10" };
    const first = await orderPage(filters);
    expect(first).toContain("PAGE-40");
    expect(first).not.toContain("PAGE-00");
    expect(first).toContain("page=2&amp;status=PENDING&amp;q=Pagination+Shopper&amp;from=2026-11-10&amp;to=2026-11-10");
    const second = await orderPage({ ...filters, page: "2" });
    expect(second).toContain("PAGE-00");
    expect(second).not.toContain("PAGE-01");
    expect(await orderPage({ ...filters, status: "SHIPPED" })).toContain("No orders match these filters.");
  });

  it("delivers a COD order, then refunds its specific payment while retaining history and stock", async () => {
    const staff = await createAccount({ role: "EMPLOYEE", fullName: "Workflow Employee" });
    const customer = await createAccount();
    const { orderId } = await createOrder(customer.accountId);
    const { variantId } = await createProduct({ stock: 8 });
    await db.insert(orderItem).values({ orderId, variantId, quantity: 2, unitPrice: "25.00" });
    const [cod] = await db.insert(payment).values({ orderId, method: "COD", amount: "50.00" }).returning();
    await signIn(staff.accountId);

    for (const [expectedStatus, status] of [
      ["PENDING", "PROCESSING"],
      ["PROCESSING", "SHIPPED"],
      ["SHIPPED", "DELIVERED"],
    ] as const) {
      expect(await advanceOrderAction({ orderId, expectedStatus, status })).toHaveProperty("notice");
    }
    const delivered = await getStaffOrderDetails(orderId);
    expect(delivered?.history.map(({ statusCode, actorName }) => [statusCode, actorName])).toEqual([
      ["PROCESSING", "Workflow Employee"],
      ["SHIPPED", "Workflow Employee"],
      ["DELIVERED", "Workflow Employee"],
    ]);
    expect(delivered?.payments).toMatchObject([{ paymentId: cod.paymentId, status: "PAID" }]);
    expect(await detailsPage(orderId)).toContain("Mark refunded");

    expect(await refundPaymentAction({ orderId, paymentId: cod.paymentId })).toHaveProperty("notice");
    const refunded = await getStaffOrderDetails(orderId);
    expect(refunded?.history).toEqual(delivered?.history);
    expect(refunded?.statusCode).toBe("DELIVERED");
    expect(refunded?.items).toMatchObject([{ quantity: 2, unitPrice: "25.00", stockQuantity: 8 }]);
    expect(refunded?.payments).toMatchObject([{ paymentId: cod.paymentId, status: "REFUNDED" }]);
    expect(await detailsPage(orderId)).not.toContain("Mark refunded");
    expect(await auditFor(staff.accountId, "PAYMENT_REFUNDED")).toHaveLength(1);
  });

  it("records cancellation and restores stock once across repeated action requests", async () => {
    const staff = await createAccount({ role: "EMPLOYEE", fullName: "Cancellation Employee" });
    const customer = await createAccount();
    const { orderId } = await createOrder(customer.accountId);
    const { variantId } = await createProduct({ stock: 4 });
    await db.insert(orderItem).values({ orderId, variantId, quantity: 3, unitPrice: "12.00" });
    await signIn(staff.accountId);
    const form = new FormData();
    form.set("reason", "Customer changed plans");
    const reference = { orderId, expectedStatus: "PENDING" } as const;

    expect(await cancelOrderAction(reference, {}, form)).toHaveProperty("notice");
    expect(await cancelOrderAction(reference, {}, form)).toHaveProperty("error");
    const details = await getStaffOrderDetails(orderId);
    expect(details?.history).toMatchObject([
      {
        statusCode: "CANCELLED",
        actorName: "Cancellation Employee",
        note: "Customer changed plans",
        changedAt: expect.any(Date),
      },
    ]);
    expect(details?.items).toMatchObject([{ stockQuantity: 7 }]);
    expect(await detailsPage(orderId)).toContain("Customer changed plans");
    expect(await auditFor(staff.accountId, "STOCK_CHANGED")).toHaveLength(1);
  });

  it("connects stock adjustments and alert closure to fresh dashboard counts", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    const manager = await createAccount({ role: "MANAGER" });
    const { variantId, name } = await createProduct({ stock: 5 });
    const before = await countStockShortages();
    await signIn(employee.accountId);
    expect(await sendLowStockAlertAction(variantId)).toHaveProperty("notice");
    expect(await sendLowStockAlertAction(variantId)).toHaveProperty("error");
    expect(await countStockShortages()).toEqual(before);

    await signIn(manager.accountId);
    const form = new FormData();
    form.set("type", "increase");
    form.set("quantity", "1");
    expect(await adjustStockAction({ variantId, expectedStock: 5 }, {}, form)).toHaveProperty("notice");
    expect((await listStock({ q: name })).rows).toMatchObject([
      { quantity: 6, status: "in-stock", hasOpenAlert: false },
    ]);
    expect(await countStockShortages()).toEqual({ ...before, low: before.low - 1 });
    expect(await stockPage({ q: name, status: "low" })).toContain("No low-stock products match these filters.");
    expect(
      await db
        .select()
        .from(stockAlert)
        .where(and(eq(stockAlert.variantId, variantId), eq(stockAlert.sentBy, employee.accountId))),
    ).toMatchObject([{ quantityAtSend: 5, closedAt: expect.any(Date), closedBy: manager.accountId }]);
    expect(await auditFor(manager.accountId, "STOCK_CHANGED")).toHaveLength(1);
    const dashboard = renderToStaticMarkup(await Overview());
    expect(dashboard.split('href="/office/stock?status=low"')[1]?.split("</a>")[0]).toContain(
      `tabular-nums">${before.low - 1}</span>`,
    );
  });

  it("denies customers at the routes and fulfillment actions and distinguishes delegated stock access", async () => {
    const customer = await createAccount();
    const manager = await createAccount({ role: "MANAGER" });
    const granted = await createAccount({ role: "EMPLOYEE" });
    const ungranted = await createAccount({ role: "EMPLOYEE" });
    await db
      .insert(staffPermission)
      .values({ staffId: granted.accountId, grantedBy: manager.accountId, permissionCode: Permission.AdjustStock });
    const { orderId } = await createOrder(customer.accountId);
    await signIn(customer.accountId);
    await expect(orderPage()).rejects.toThrow("Forbidden");
    await expect(detailsPage(orderId)).rejects.toThrow("Forbidden");
    await expect(stockPage()).rejects.toThrow("Forbidden");
    await expect(advanceOrderAction({ orderId, expectedStatus: "PENDING", status: "PROCESSING" })).rejects.toThrow(
      "Forbidden",
    );
    await expect(cancelOrderAction({ orderId, expectedStatus: "PENDING" }, {}, new FormData())).rejects.toThrow(
      "Forbidden",
    );

    await signIn(granted.accountId);
    expect(await stockPage()).toContain("Adjust stock");
    await signIn(ungranted.accountId);
    expect(await stockPage()).not.toContain("Adjust stock");
    expect(await auditFor(customer.accountId, "ACCESS_DENIED")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ details: Permission.ViewOrders }),
        expect.objectContaining({ details: Permission.ViewStock }),
        expect.objectContaining({ details: Permission.UpdateOrderStatus }),
        expect.objectContaining({ details: Permission.CancelAnyOrder }),
      ]),
    );
  });
});
