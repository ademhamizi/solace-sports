import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { account, staff } from "./accounts";
import { productVariant } from "./catalog";

/**
 * A low-stock alert an employee sends to the manager (FR-EMP-28 to 30, FR-MGR-26).
 * One open alert per variant at a time. A trigger closes it when a manager updates that variant's stock.
 */
export const stockAlert = pgTable(
  "stock_alert",
  {
    alertId: integer().primaryKey().generatedAlwaysAsIdentity(),
    variantId: integer()
      .notNull()
      .references(() => productVariant.variantId, { onDelete: "cascade" }),
    sentBy: integer()
      .notNull()
      .references(() => staff.staffId, { onDelete: "restrict" }),
    sentAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    quantityAtSend: integer().notNull(),
    closedAt: timestamp({ withTimezone: true }),
    closedBy: integer().references(() => account.accountId, { onDelete: "restrict" }),
  },
  (t) => [
    uniqueIndex("uq_stock_alert_open")
      .on(t.variantId)
      .where(sql`${t.closedAt} is null`),
    check("ck_stock_alert_quantity", sql`${t.quantityAtSend} >= 0`),
    index().on(t.sentBy),
  ],
);
