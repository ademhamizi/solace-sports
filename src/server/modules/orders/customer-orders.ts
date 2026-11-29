import { and, asc, desc, eq, sql } from "drizzle-orm";
import { type Actor, db, withActor } from "@/server/db";
import {
  customerOrder,
  type OrderStatusCode,
  orderItem,
  orderStatus,
  orderStatusHistory,
  payment,
  product,
  productVariant,
} from "@/server/db/schema";

export const CANCELLED_BY_CUSTOMER = "Cancelled by customer";

/** The customer's orders, newest first (FR-CUS-31, FR-CUS-33, FR-CUS-34). */
export async function listOwnOrders(customerId: number) {
  return db
    .select({
      orderNumber: customerOrder.orderNumber,
      orderDate: customerOrder.orderDate,
      totalAmount: customerOrder.totalAmount,
      statusCode: customerOrder.statusCode,
      status: orderStatus.displayName,
      items: sql<number>`(select coalesce(sum(${orderItem.quantity}), 0) from ${orderItem}
        where ${orderItem.orderId} = ${customerOrder.orderId})`.mapWith(Number),
    })
    .from(customerOrder)
    .innerJoin(orderStatus, eq(orderStatus.statusCode, customerOrder.statusCode))
    .where(eq(customerOrder.customerId, customerId))
    .orderBy(desc(customerOrder.orderDate), desc(customerOrder.orderId));
}

/**
 * One order of this customer with its items, payment and status history
 * (FR-CUS-32, FR-CUS-50, FR-CUS-55). Null when the order is not theirs.
 */
export async function getOwnOrder(customerId: number, orderNumber: string) {
  const [order] = await db
    .select()
    .from(customerOrder)
    .where(and(eq(customerOrder.orderNumber, orderNumber), eq(customerOrder.customerId, customerId)));
  if (!order) return null;

  const [items, [paidWith], history] = await Promise.all([
    db
      .select({
        productId: product.productId,
        name: product.name,
        imageUrl: product.imageUrl,
        size: productVariant.size,
        color: productVariant.color,
        quantity: orderItem.quantity,
        unitPrice: orderItem.unitPrice,
      })
      .from(orderItem)
      .innerJoin(productVariant, eq(productVariant.variantId, orderItem.variantId))
      .innerJoin(product, eq(product.productId, productVariant.productId))
      .where(eq(orderItem.orderId, order.orderId))
      .orderBy(asc(product.name)),
    db.select().from(payment).where(eq(payment.orderId, order.orderId)),
    db
      .select({
        statusCode: orderStatusHistory.statusCode,
        status: orderStatus.displayName,
        changedAt: orderStatusHistory.changedAt,
        note: orderStatusHistory.note,
      })
      .from(orderStatusHistory)
      .innerJoin(orderStatus, eq(orderStatus.statusCode, orderStatusHistory.statusCode))
      .where(eq(orderStatusHistory.orderId, order.orderId))
      .orderBy(asc(orderStatusHistory.changedAt), asc(orderStatusHistory.historyId)),
  ]);

  const cancelled = order.statusCode === "CANCELLED" ? history.findLast((h) => h.statusCode === "CANCELLED") : null;
  return {
    ...order,
    items,
    payment: paidWith ?? null,
    history,
    cancelReason: cancelled ? (cancelled.note ?? "No reason given") : null,
  };
}

export type OwnOrder = NonNullable<Awaited<ReturnType<typeof getOwnOrder>>>;

export type CancelResult =
  | { ok: true }
  | { ok: false; reason: "not-found" }
  | { ok: false; reason: "not-pending" | "changed"; status: OrderStatusCode; message: string };

/**
 * Cancels a customer's own Pending order (FR-CUS-51 to FR-CUS-54). `seenAt` is the order's
 * `updatedAt` when the customer opened it: if anyone changed the order since, nothing is
 * cancelled and the current status is shown instead. Stock goes back in the same
 * transaction as the status change (FR-SYS-09), and a card or Whish payment is refunded (IF-2).
 */
export async function cancelOwnOrder(actor: Actor, orderNumber: string, seenAt: string): Promise<CancelResult> {
  return withActor(actor, async (tx) => {
    const [order] = await tx
      .select()
      .from(customerOrder)
      .where(and(eq(customerOrder.orderNumber, orderNumber), eq(customerOrder.customerId, actor.accountId)))
      .for("update");
    if (!order) return { ok: false, reason: "not-found" } as const;

    const status = order.statusCode;
    if (order.updatedAt.toISOString() !== seenAt) {
      return {
        ok: false,
        reason: "changed",
        status,
        message:
          "This order was updated while you were looking at it, so it was not cancelled. Here is its current status.",
      } as const;
    }
    if (status !== "PENDING") {
      return {
        ok: false,
        reason: "not-pending",
        status,
        message: "Only a Pending order can be cancelled online. Please contact the store and we will help.",
      } as const;
    }

    await tx
      .update(customerOrder)
      .set({ statusCode: "CANCELLED", updatedAt: sql`now()` })
      .where(eq(customerOrder.orderId, order.orderId));

    await tx.insert(orderStatusHistory).values({
      orderId: order.orderId,
      statusCode: "CANCELLED",
      changedBy: actor.accountId,
      note: CANCELLED_BY_CUSTOMER,
    });

    const lines = await tx
      .select({ variantId: orderItem.variantId, quantity: orderItem.quantity })
      .from(orderItem)
      .where(eq(orderItem.orderId, order.orderId));
    for (const line of lines) {
      await tx
        .update(productVariant)
        .set({ stockQuantity: sql`${productVariant.stockQuantity} + ${line.quantity}` })
        .where(eq(productVariant.variantId, line.variantId));
    }

    await tx
      .update(payment)
      .set({ status: "REFUNDED", updatedAt: sql`now()` })
      .where(and(eq(payment.orderId, order.orderId), eq(payment.status, "PAID")));

    return { ok: true } as const;
  });
}
