import "server-only";
import { and, asc, desc, eq, gt, gte, lt, lte, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { customerOrder, orderItem, product, productVariant, sport } from "@/server/db/schema";
import { dayKey } from "@/lib/dates";

/**
 * Manager sales reports (Phase III Table 9, "Reports"): sales by period (FR-MGR-18),
 * by product (FR-MGR-19), by sport (FR-MGR-20) and the low-stock report (FR-MGR-21).
 *
 * The rules every sales report follows:
 * - Cancelled orders never count. Every other status does, from Pending to Delivered.
 * - A line is worth `order_item.quantity × order_item.unit_price`, the price the customer
 *   paid, so later price changes do not rewrite past sales.
 * - Refunds are not subtracted: payments are not read at all.
 * - A range covers whole Beirut days, both ends included: from 00:00 on the start date
 *   to just before 00:00 on the day after the end date, Beirut time.
 */

export type DateRange = { from: string; to: string };

const day = z.iso.date();

export type RangeResult = { ok: true; range: DateRange } | { ok: false; error: string; from: string; to: string };

/**
 * Reads the report dates from the address bar. Without dates, the report covers this
 * month so far, in Beirut. Wrong or reversed dates give a message and no report.
 */
export function readRange(params: { from?: unknown; to?: unknown }, now = new Date()): RangeResult {
  const today = dayKey(now);
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const from = text(params.from) || `${today.slice(0, 8)}01`;
  const to = text(params.to) || today;

  if (!day.safeParse(from).success || !day.safeParse(to).success) {
    return { ok: false, error: "Enter both dates as real calendar dates.", from, to };
  }
  if (from > to) return { ok: false, error: "The start date must be on or before the end date.", from, to };
  return { ok: true, range: { from, to } };
}

/** Start of the first day, in Beirut. */
const rangeStart = (range: DateRange) => sql`(${range.from}::date)::timestamp at time zone 'Asia/Beirut'`;
/** Start of the day after the last day, in Beirut, so the last day is included in full. */
const rangeEnd = (range: DateRange) => sql`(${range.to}::date + 1)::timestamp at time zone 'Asia/Beirut'`;

/** Orders that count as sales in the range: placed inside it and not cancelled. */
const countedOrders = (range: DateRange) =>
  and(
    ne(customerOrder.statusCode, "CANCELLED"),
    gte(customerOrder.orderDate, rangeStart(range)),
    lt(customerOrder.orderDate, rangeEnd(range)),
  );

/** Quantity × the stored unit price, to the cent; "0.00" when nothing sold. */
const salesValue = sql<string>`coalesce(sum(${orderItem.quantity} * ${orderItem.unitPrice}), 0)::numeric(14, 2)::text`;
const quantitySold = sql<number>`coalesce(sum(${orderItem.quantity}), 0)`.mapWith(Number);

/** FR-MGR-18: the number of orders and their sales value in the range, with a line per Beirut day. */
export async function salesByPeriod(range: DateRange) {
  const beirutDay = sql<string>`to_char(${customerOrder.orderDate} at time zone 'Asia/Beirut', 'YYYY-MM-DD')`;

  const [[totals], days] = await Promise.all([
    db
      .select({
        orders: sql<number>`count(distinct ${customerOrder.orderId})`.mapWith(Number),
        quantity: quantitySold,
        sales: salesValue,
      })
      .from(customerOrder)
      .innerJoin(orderItem, eq(orderItem.orderId, customerOrder.orderId))
      .where(countedOrders(range)),
    db
      .select({
        day: beirutDay,
        orders: sql<number>`count(distinct ${customerOrder.orderId})`.mapWith(Number),
        quantity: quantitySold,
        sales: salesValue,
      })
      .from(customerOrder)
      .innerJoin(orderItem, eq(orderItem.orderId, customerOrder.orderId))
      .where(countedOrders(range))
      .groupBy(beirutDay)
      .orderBy(asc(beirutDay)),
  ]);

  return { range, ...totals, days };
}

/**
 * FR-MGR-19: each product sold in the range, with the quantity and sales value of all its
 * sizes and colours. Best sellers by value first, then by quantity, then by name.
 * Products deactivated since still appear: they were sold.
 */
export async function salesByProduct(range: DateRange) {
  const sales = sql`sum(${orderItem.quantity} * ${orderItem.unitPrice})`;
  return db
    .select({
      productId: product.productId,
      name: product.name,
      sport: sport.name,
      isActive: product.isActive,
      quantity: quantitySold,
      sales: salesValue,
    })
    .from(orderItem)
    .innerJoin(customerOrder, eq(customerOrder.orderId, orderItem.orderId))
    .innerJoin(productVariant, eq(productVariant.variantId, orderItem.variantId))
    .innerJoin(product, eq(product.productId, productVariant.productId))
    .innerJoin(sport, eq(sport.sportId, product.sportId))
    .where(countedOrders(range))
    .groupBy(product.productId, sport.sportId)
    .orderBy(
      desc(sales),
      desc(sql`sum(${orderItem.quantity})`),
      asc(sql`lower(${product.name})`),
      asc(product.productId),
    );
}

/** FR-MGR-20: quantity and sales value per sport, through each sold product's sport. */
export async function salesBySport(range: DateRange) {
  const sales = sql`sum(${orderItem.quantity} * ${orderItem.unitPrice})`;
  return db
    .select({
      sportId: sport.sportId,
      name: sport.name,
      isActive: sport.isActive,
      quantity: quantitySold,
      sales: salesValue,
    })
    .from(orderItem)
    .innerJoin(customerOrder, eq(customerOrder.orderId, orderItem.orderId))
    .innerJoin(productVariant, eq(productVariant.variantId, orderItem.variantId))
    .innerJoin(product, eq(product.productId, productVariant.productId))
    .innerJoin(sport, eq(sport.sportId, product.sportId))
    .where(countedOrders(range))
    .groupBy(sport.sportId)
    .orderBy(desc(sales), asc(sql`lower(${sport.name})`), asc(sport.sportId));
}

/**
 * FR-MGR-21: active sizes and colours with stock above zero and at or below their
 * product's low-stock threshold. Out-of-stock and inactive variants are left out.
 * Lowest stock first, so the most urgent rows lead.
 */
export async function lowStockReport() {
  return db
    .select({
      variantId: productVariant.variantId,
      productId: product.productId,
      productName: product.name,
      productActive: product.isActive,
      sku: productVariant.sku,
      size: productVariant.size,
      color: productVariant.color,
      quantity: productVariant.stockQuantity,
      threshold: product.lowStockThreshold,
    })
    .from(productVariant)
    .innerJoin(product, eq(product.productId, productVariant.productId))
    .where(
      and(
        eq(productVariant.isActive, true),
        gt(productVariant.stockQuantity, 0),
        lte(productVariant.stockQuantity, product.lowStockThreshold),
      ),
    )
    .orderBy(
      asc(productVariant.stockQuantity),
      asc(sql`lower(${product.name})`),
      asc(productVariant.sku),
      asc(productVariant.variantId),
    );
}

export type PeriodReport = Awaited<ReturnType<typeof salesByPeriod>>;
export type ProductSalesRow = Awaited<ReturnType<typeof salesByProduct>>[number];
export type SportSalesRow = Awaited<ReturnType<typeof salesBySport>>[number];
export type LowStockRow = Awaited<ReturnType<typeof lowStockReport>>[number];
