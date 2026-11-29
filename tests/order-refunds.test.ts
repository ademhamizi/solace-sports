import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import OrderDetailsPage from "@/app/office/orders/[orderId]/page";
import { refundPaymentAction } from "@/app/office/orders/actions";
import { Permission } from "@/server/auth/permissions";
import { startSession } from "@/server/auth/sessions";
import { db } from "@/server/db";
import {
  customerOrder,
  orderItem,
  orderStatusHistory,
  payment,
  productVariant,
  rolePermission,
} from "@/server/db/schema";
import { eventsOfKind } from "@/server/modules/audit/events";
import { refundPayment } from "@/server/modules/orders/mutations";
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

async function renderDetails(orderId: number) {
  return renderToStaticMarkup(
    await OrderDetailsPage({
      params: Promise.resolve({ orderId: String(orderId) }),
      searchParams: Promise.resolve({}),
    }),
  );
}

async function createPaidOrder(
  status: "PENDING" | "DELIVERED" | "CANCELLED" = "PENDING",
  method: "COD" | "ONLINE_SIM" = "COD",
) {
  const customer = await createAccount();
  const order = await createOrder(customer.accountId, status);
  const [paid] = await db
    .insert(payment)
    .values({
      orderId: order.orderId,
      status: "PAID",
      method,
      amount: order.totalAmount,
      updatedAt: new Date(0),
    })
    .returning();
  return { customer, order, paid };
}

describe("Staff payment refunds", () => {
  it.each([
    { role: "EMPLOYEE", status: "DELIVERED", method: "COD" },
    { role: "MANAGER", status: "CANCELLED", method: "ONLINE_SIM" },
  ] as const)(
    "lets a $role refund $method on a $status order without changing fulfillment",
    async ({ role, status, method }) => {
      const staff = await createAccount({ role });
      const { order, paid } = await createPaidOrder(status, method);
      const { orderId } = order;
      const { variantId } = await createProduct({ stock: 7 });
      const [item] = await db
        .insert(orderItem)
        .values({ orderId, variantId, quantity: 2, unitPrice: "25.00" })
        .returning();
      const [history] = await db
        .insert(orderStatusHistory)
        .values({ orderId, statusCode: status, changedBy: staff.accountId })
        .returning();
      const [otherPayment] = await db
        .insert(payment)
        .values({ orderId, status: "PAID", method, amount: "10.00" })
        .returning();
      await signIn(staff.accountId);

      const before = await renderDetails(orderId);
      expect(before).toContain(`Mark refunded for payment ${paid.paymentId}`);
      expect(before).not.toContain("Order actions");
      expect(await refundPaymentAction({ orderId, paymentId: paid.paymentId })).toEqual({
        notice: "Payment marked as refunded.",
      });
      expect(revalidatePath).toHaveBeenCalledWith(`/office/orders/${orderId}`);

      const after = await renderDetails(orderId);
      expect(after).toContain("REFUNDED");
      expect(after).not.toContain(`Mark refunded for payment ${paid.paymentId}`);
      expect(after).toContain(`Mark refunded for payment ${otherPayment.paymentId}`);
      expect(after).not.toContain("Order actions");

      const [refunded] = await db.select().from(payment).where(eq(payment.paymentId, paid.paymentId));
      expect(refunded).toEqual({ ...paid, status: "REFUNDED", updatedAt: expect.any(Date) });
      expect(refunded.updatedAt.getTime()).toBeGreaterThan(paid.updatedAt.getTime());
      expect(await db.select().from(payment).where(eq(payment.paymentId, otherPayment.paymentId))).toEqual([
        otherPayment,
      ]);
      expect(await db.select().from(customerOrder).where(eq(customerOrder.orderId, orderId))).toEqual([order]);
      expect(await db.select().from(orderItem).where(eq(orderItem.orderId, orderId))).toEqual([item]);
      expect(await db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, orderId))).toEqual([
        history,
      ]);
      expect(await db.select().from(productVariant).where(eq(productVariant.variantId, variantId))).toMatchObject([
        { stockQuantity: 7 },
      ]);

      expect(eventsOfKind("change")).toContain("PAYMENT_REFUNDED");
      expect(await auditFor(staff.accountId)).toMatchObject([
        {
          eventType: "PAYMENT_REFUNDED",
          accountId: staff.accountId,
          entityType: "PAYMENT",
          entityId: String(paid.paymentId),
          details: `Order #${orderId}`,
        },
      ]);
    },
  );

  it("denies both customers and employees without order update permission", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    const { customer, order, paid } = await createPaidOrder("DELIVERED");
    const reference = { orderId: order.orderId, paymentId: paid.paymentId };
    const [permission] = await db
      .delete(rolePermission)
      .where(
        and(eq(rolePermission.roleCode, "EMPLOYEE"), eq(rolePermission.permissionCode, Permission.UpdateOrderStatus)),
      )
      .returning();

    try {
      await signIn(employee.accountId);
      expect(await renderDetails(order.orderId)).not.toContain("Mark refunded");
      await expect(refundPaymentAction(reference)).rejects.toThrow("Forbidden");
      expect(await auditFor(employee.accountId, "ACCESS_DENIED")).toMatchObject([
        { details: Permission.UpdateOrderStatus },
      ]);

      await signIn(customer.accountId);
      await expect(refundPaymentAction(reference)).rejects.toThrow("Forbidden");
      expect(await auditFor(customer.accountId, "ACCESS_DENIED")).toMatchObject([
        { details: Permission.UpdateOrderStatus },
      ]);
      expect(await db.select().from(payment).where(eq(payment.paymentId, paid.paymentId))).toEqual([paid]);
    } finally {
      await db.insert(rolePermission).values(permission);
    }
  });

  it("rejects unpaid, already-refunded, missing, invalid, and unrelated payments", async () => {
    const staff = await createAccount({ role: "EMPLOYEE" });
    const {
      customer,
      order: { orderId },
      paid,
    } = await createPaidOrder();
    const otherOrder = await createOrder(customer.accountId);
    const records = await db
      .insert(payment)
      .values(
        (["PENDING", "DECLINED", "FAILED", "REFUNDED"] as const).map((status) => ({
          orderId,
          status,
          method: "ONLINE_SIM" as const,
          amount: "10.00",
        })),
      )
      .returning();
    await signIn(staff.accountId);

    for (const { paymentId } of records) {
      expect(await refundPaymentAction({ orderId, paymentId })).toHaveProperty("error");
    }
    expect(await refundPaymentAction({ orderId, paymentId: 2_147_483_647 })).toHaveProperty("error");
    expect(await refundPaymentAction({ orderId: otherOrder.orderId, paymentId: paid.paymentId })).toHaveProperty(
      "error",
    );
    expect(await refundPaymentAction({ orderId, paymentId: 0 })).toHaveProperty("error");
    expect(await refundPaymentAction({ orderId: -1, paymentId: paid.paymentId })).toHaveProperty("error");

    expect(await db.select().from(payment).where(eq(payment.orderId, orderId)).orderBy(payment.paymentId)).toEqual([
      paid,
      ...records,
    ]);
    expect(await auditFor(staff.accountId, "PAYMENT_REFUNDED")).toHaveLength(0);
  });

  it("allows only one concurrent refund and writes one attributed audit event", async () => {
    const staff = await createAccount({ role: "EMPLOYEE" });
    const { order, paid } = await createPaidOrder();
    const reference = { orderId: order.orderId, paymentId: paid.paymentId };
    const results = await Promise.all([refundPayment(staff, reference), refundPayment(staff, reference)]);

    expect(results.filter((result) => result.notice)).toHaveLength(1);
    expect(results.filter((result) => result.error)).toHaveLength(1);
    expect(await db.select().from(payment).where(eq(payment.paymentId, paid.paymentId))).toMatchObject([
      { status: "REFUNDED" },
    ]);
    expect(await auditFor(staff.accountId, "PAYMENT_REFUNDED")).toMatchObject([
      { accountId: staff.accountId, entityId: String(paid.paymentId) },
    ]);
  });

  it("rolls a refund back when the audit insert fails its actor foreign key", async () => {
    const { order, paid } = await createPaidOrder();
    const missingActor = { accountId: 2_147_483_647, roleCode: "EMPLOYEE" } as const;
    await expect(refundPayment(missingActor, { orderId: order.orderId, paymentId: paid.paymentId })).rejects.toThrow(
      /insert into "audit_log"/i,
    );
    expect(await db.select().from(payment).where(eq(payment.paymentId, paid.paymentId))).toEqual([paid]);
  });
});
