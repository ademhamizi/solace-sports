import { asc, eq, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/server/db";
import { account, product, productVariant, stockAlert } from "@/server/db/schema";

const sender = alias(account, "sender");

/**
 * The low-stock alerts employees sent that are still open, oldest first, for the manager
 * dashboard (FR-MGR-26, FR-EMP-29): product, size, colour, current quantity, the date and
 * the employee's name. An alert closes by itself when a manager updates that variant's
 * stock (database trigger, migration 0004), so it drops off this list.
 */
export async function listOpenAlerts() {
  return db
    .select({
      alertId: stockAlert.alertId,
      sentAt: stockAlert.sentAt,
      quantityAtSend: stockAlert.quantityAtSend,
      sentBy: sender.fullName,
      productId: product.productId,
      productName: product.name,
      lowStockThreshold: product.lowStockThreshold,
      variantId: productVariant.variantId,
      sku: productVariant.sku,
      size: productVariant.size,
      color: productVariant.color,
      quantity: productVariant.stockQuantity,
    })
    .from(stockAlert)
    .innerJoin(productVariant, eq(productVariant.variantId, stockAlert.variantId))
    .innerJoin(product, eq(product.productId, productVariant.productId))
    .innerJoin(sender, eq(sender.accountId, stockAlert.sentBy))
    .where(isNull(stockAlert.closedAt))
    .orderBy(asc(stockAlert.sentAt), asc(stockAlert.alertId));
}

export type OpenAlert = Awaited<ReturnType<typeof listOpenAlerts>>[number];
