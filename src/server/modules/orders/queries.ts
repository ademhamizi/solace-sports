import "server-only";
import { and, count, desc, eq, gte, ilike, inArray, lt, or, type SQL, sql } from "drizzle-orm";
import { db } from "@/server/db";
import {
  account,
  customer,
  customerOrder,
  orderItem,
  orderStatus,
  orderStatusHistory,
  payment,
  product,
  productVariant,
  type OrderStatusCode,
} from "@/server/db/schema";

const PAGE_SIZE = 40;

type OrderFilters = {
  status?: OrderStatusCode;
  q?: string;
  from?: string;
  to?: string;
  page?: number;
};

const orderSummary = {
  orderId: customerOrder.orderId,
  orderNumber: customerOrder.orderNumber,
  customerName: account.fullName,
  orderDate: customerOrder.orderDate,
  status: orderStatus.displayName,
  total: customerOrder.totalAmount,
};

export async function countWorkQueueOrders() {
  const rows = await db
    .select({ status: customerOrder.statusCode, total: count() })
    .from(customerOrder)
    .where(inArray(customerOrder.statusCode, ["PENDING", "PROCESSING", "SHIPPED"]))
    .groupBy(customerOrder.statusCode);

  const totals = new Map(rows.map(({ status, total }) => [status, total]));
  return {
    pending: totals.get("PENDING") ?? 0,
    processing: totals.get("PROCESSING") ?? 0,
    shipped: totals.get("SHIPPED") ?? 0,
  };
}

export async function listStaffOrders({ status, q, from, to, page = 1 }: OrderFilters) {
  const conditions: SQL[] = [];
  if (status) conditions.push(eq(customerOrder.statusCode, status));
  if (from) conditions.push(gte(customerOrder.orderDate, sql`(${from}::date)::timestamp at time zone 'Asia/Beirut'`));
  if (to) conditions.push(lt(customerOrder.orderDate, sql`(${to}::date + 1)::timestamp at time zone 'Asia/Beirut'`));
  if (q) {
    const term = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
    conditions.push(or(ilike(customerOrder.orderNumber, term), ilike(account.fullName, term))!);
  }

  const where = and(...conditions);
  const [{ total }] = await db
    .select({ total: count() })
    .from(customerOrder)
    .innerJoin(customer, eq(customer.customerId, customerOrder.customerId))
    .innerJoin(account, eq(account.accountId, customer.customerId))
    .where(where);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const rows = await db
    .select(orderSummary)
    .from(customerOrder)
    .innerJoin(customer, eq(customer.customerId, customerOrder.customerId))
    .innerJoin(account, eq(account.accountId, customer.customerId))
    .innerJoin(orderStatus, eq(orderStatus.statusCode, customerOrder.statusCode))
    .where(where)
    .orderBy(
      desc(sql`${customerOrder.statusCode} = 'PENDING'`),
      desc(customerOrder.orderDate),
      desc(customerOrder.orderId),
    )
    .limit(PAGE_SIZE)
    .offset((currentPage - 1) * PAGE_SIZE);

  return { rows, page: currentPage, pages };
}

export async function getStaffOrderDetails(orderId: number) {
  const [order] = await db
    .select({
      ...orderSummary,
      statusCode: customerOrder.statusCode,
      deliveryStreet: customerOrder.deliveryStreet,
      deliveryCity: customerOrder.deliveryCity,
      deliveryPhone: customerOrder.deliveryPhone,
      deliveryNotes: customerOrder.deliveryNotes,
    })
    .from(customerOrder)
    .innerJoin(customer, eq(customer.customerId, customerOrder.customerId))
    .innerJoin(account, eq(account.accountId, customer.customerId))
    .innerJoin(orderStatus, eq(orderStatus.statusCode, customerOrder.statusCode))
    .where(eq(customerOrder.orderId, orderId))
    .limit(1);
  if (!order) return null;

  const items = await db
    .select({
      variantId: orderItem.variantId,
      name: product.name,
      sku: productVariant.sku,
      size: productVariant.size,
      color: productVariant.color,
      quantity: orderItem.quantity,
      unitPrice: orderItem.unitPrice,
      stockQuantity: productVariant.stockQuantity,
    })
    .from(orderItem)
    .innerJoin(productVariant, eq(productVariant.variantId, orderItem.variantId))
    .innerJoin(product, eq(product.productId, productVariant.productId))
    .where(eq(orderItem.orderId, orderId))
    .orderBy(product.name, productVariant.sku);

  const [history, payments] = await Promise.all([
    db
      .select({
        historyId: orderStatusHistory.historyId,
        statusCode: orderStatusHistory.statusCode,
        status: orderStatus.displayName,
        changedAt: orderStatusHistory.changedAt,
        actorName: account.fullName,
        note: orderStatusHistory.note,
      })
      .from(orderStatusHistory)
      .innerJoin(orderStatus, eq(orderStatus.statusCode, orderStatusHistory.statusCode))
      .leftJoin(account, eq(account.accountId, orderStatusHistory.changedBy))
      .where(eq(orderStatusHistory.orderId, orderId))
      .orderBy(orderStatusHistory.changedAt, orderStatusHistory.historyId),
    db
      .select({ paymentId: payment.paymentId, method: payment.method, status: payment.status })
      .from(payment)
      .where(eq(payment.orderId, orderId))
      .orderBy(payment.paymentId),
  ]);
  const pendingCod =
    order.statusCode === "SHIPPED" &&
    payments.length === 1 &&
    payments[0].method === "COD" &&
    payments[0].status === "PENDING";

  return { ...order, items, history, payments, pendingCod };
}
