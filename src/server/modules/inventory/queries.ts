import "server-only";
import { and, count, eq, exists, ilike, isNull, or, type SQL, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { category, product, productVariant, sport, stockAlert } from "@/server/db/schema";

const PAGE_SIZE = 40;

export const stockStatuses = ["out", "low", "in-stock"] as const;
type StockStatus = (typeof stockStatuses)[number];
type StockFilters = {
  q?: string;
  status?: StockStatus;
  category?: number;
  sport?: number;
  page?: number;
};

const stockStatus = sql<StockStatus>`case
  when ${productVariant.stockQuantity} = 0 then 'out'
  when ${productVariant.stockQuantity} <= ${product.lowStockThreshold} then 'low'
  else 'in-stock'
end`;

export async function countStockShortages() {
  const [totals] = await db
    .select({
      low: sql<number>`count(*) filter (where ${stockStatus} = 'low')`.mapWith(Number),
      out: sql<number>`count(*) filter (where ${stockStatus} = 'out')`.mapWith(Number),
    })
    .from(productVariant)
    .innerJoin(product, eq(product.productId, productVariant.productId));

  return totals;
}

export async function listStock({ q, status, category, sport, page = 1 }: StockFilters) {
  const conditions: SQL[] = [];
  if (q) {
    const term = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
    conditions.push(or(ilike(product.name, term), ilike(productVariant.sku, term))!);
  }
  if (status) conditions.push(eq(stockStatus, status));
  if (category) conditions.push(eq(product.categoryId, category));
  if (sport) conditions.push(eq(product.sportId, sport));

  const where = and(...conditions);
  const [{ total }] = await db
    .select({ total: count() })
    .from(productVariant)
    .innerJoin(product, eq(product.productId, productVariant.productId))
    .where(where);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const rows = await db
    .select({
      variantId: productVariant.variantId,
      productName: product.name,
      sku: productVariant.sku,
      size: productVariant.size,
      colour: productVariant.color,
      quantity: productVariant.stockQuantity,
      status: stockStatus,
      hasOpenAlert: exists(
        db
          .select({ id: stockAlert.alertId })
          .from(stockAlert)
          .where(and(eq(stockAlert.variantId, productVariant.variantId), isNull(stockAlert.closedAt))),
      ).mapWith(Boolean),
    })
    .from(productVariant)
    .innerJoin(product, eq(product.productId, productVariant.productId))
    .where(where)
    .orderBy(product.name, productVariant.sku, productVariant.variantId)
    .limit(PAGE_SIZE)
    .offset((currentPage - 1) * PAGE_SIZE);

  return { rows, page: currentPage, pages };
}

export async function stockFilterOptions() {
  const [categories, sports] = await Promise.all([
    db.select({ id: category.categoryId, name: category.name }).from(category).orderBy(category.name),
    db.select({ id: sport.sportId, name: sport.name }).from(sport).orderBy(sport.name),
  ]);
  return { categories, sports };
}
