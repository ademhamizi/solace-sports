import "server-only";
import { eq, sql } from "drizzle-orm";
import type { FormState } from "@/lib/form-state";
import { type Actor, type Transaction, withActor } from "@/server/db";
import {
  customerOrder,
  orderItem,
  orderStatusHistory,
  payment,
  productVariant,
  type OrderStatusCode,
} from "@/server/db/schema";
import { canCancelOrder, nextOrderStatus } from "./transitions";

type StatusChange = {
  orderId: number;
  expectedStatus: OrderStatusCode;
} & ({ status: "CANCELLED"; reason: string } | { status: Exclude<OrderStatusCode, "CANCELLED"> });

async function collectDeliveryPayment(tx: Transaction, orderId: number, now: Date) {
  const payments = await tx
    .select({ id: payment.paymentId, method: payment.method, status: payment.status })
    .from(payment)
    .where(eq(payment.orderId, orderId))
    .orderBy(payment.paymentId)
    .for("update");
  if (payments.length !== 1) {
    return "Delivery requires exactly one payment record. Check the order's payment records.";
  }

  const [record] = payments;
  if (record.method !== "COD" || record.status === "PAID") return;
  if (record.status !== "PENDING") return "This cash-on-delivery payment cannot be marked as collected.";

  await tx.update(payment).set({ status: "PAID", updatedAt: now }).where(eq(payment.paymentId, record.id));
}

async function restoreStock(tx: Transaction, orderId: number) {
  const items = await tx
    .select({ variantId: orderItem.variantId, quantity: orderItem.quantity })
    .from(orderItem)
    .where(eq(orderItem.orderId, orderId))
    .orderBy(orderItem.variantId);

  for (const { variantId, quantity } of items) {
    await tx
      .update(productVariant)
      .set({ stockQuantity: sql`${productVariant.stockQuantity} + ${quantity}` })
      .where(eq(productVariant.variantId, variantId));
  }
}

export async function changeOrderStatus(viewer: Actor, change: StatusChange): Promise<FormState> {
  const { orderId, expectedStatus, status } = change;
  const note = change.status === "CANCELLED" ? change.reason.trim() : null;
  if (note !== null && (note.length === 0 || [...note].length > 300)) {
    return { fieldErrors: { reason: "Enter a cancellation reason of 1–300 characters." } };
  }

  return withActor(viewer, async (tx) => {
    const [order] = await tx
      .select({ status: customerOrder.statusCode })
      .from(customerOrder)
      .where(eq(customerOrder.orderId, orderId))
      .for("update");
    if (!order) return { error: "Order not found." };
    if (order.status !== expectedStatus) return { error: "The order status changed. Refresh the page and try again." };

    const allowed = status === "CANCELLED" ? canCancelOrder(order.status) : nextOrderStatus(order.status) === status;
    if (!allowed) return { error: "This status change is unavailable." };

    const now = new Date();
    if (status === "DELIVERED") {
      const error = await collectDeliveryPayment(tx, orderId, now);
      if (error) return { error };
    }
    if (status === "CANCELLED") await restoreStock(tx, orderId);

    await tx
      .update(customerOrder)
      .set({ statusCode: status, updatedAt: now })
      .where(eq(customerOrder.orderId, orderId));
    await tx.insert(orderStatusHistory).values({
      orderId,
      statusCode: status,
      changedBy: viewer.accountId,
      changedAt: now,
      note,
    });
    return { notice: status === "CANCELLED" ? "Order cancelled." : "Order status updated." };
  });
}
