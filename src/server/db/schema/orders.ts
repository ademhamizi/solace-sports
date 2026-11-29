import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { account, customer } from "./accounts";
import { productVariant } from "./catalog";

const timestamptz = () => timestamp({ withTimezone: true });

export const orderStatusCodes = ["PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
export type OrderStatusCode = (typeof orderStatusCodes)[number];

/** Cash on delivery, the simulated card payment and the simulated Whish wallet payment (IF-2). */
export const paymentMethods = ["COD", "ONLINE_SIM", "WHISH_SIM"] as const;
export type PaymentMethod = (typeof paymentMethods)[number];
export const paymentStatuses = ["PENDING", "PAID", "DECLINED", "FAILED", "REFUNDED"] as const;

export const orderStatus = pgTable("order_status", {
  statusCode: varchar({ length: 20, enum: orderStatusCodes }).primaryKey(),
  displayName: varchar({ length: 40 }).notNull(),
  sequenceNo: smallint().notNull().unique(),
  isFinal: boolean().notNull(),
});

export const customerOrder = pgTable(
  "customer_order",
  {
    orderId: integer().primaryKey().generatedAlwaysAsIdentity(),
    orderNumber: varchar({ length: 20 }).notNull().unique(),
    customerId: integer()
      .notNull()
      .references(() => customer.customerId, { onDelete: "restrict" }),
    statusCode: varchar({ length: 20, enum: orderStatusCodes })
      .notNull()
      .default("PENDING")
      .references(() => orderStatus.statusCode, { onDelete: "restrict" }),
    orderDate: timestamptz().notNull().defaultNow(),
    totalAmount: numeric({ precision: 10, scale: 2 }).notNull(),
    deliveryStreet: varchar({ length: 200 }).notNull(),
    deliveryCity: varchar({ length: 100 }).notNull(),
    deliveryPhone: varchar({ length: 20 }).notNull(),
    deliveryNotes: varchar({ length: 300 }),
    updatedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    check("ck_order_total", sql`${t.totalAmount} >= 0`),
    index().on(t.customerId),
    index().on(t.statusCode),
    index().on(t.orderDate),
  ],
);

export const orderItem = pgTable(
  "order_item",
  {
    orderId: integer()
      .notNull()
      .references(() => customerOrder.orderId, { onDelete: "cascade" }),
    variantId: integer()
      .notNull()
      .references(() => productVariant.variantId, { onDelete: "restrict" }),
    quantity: integer().notNull(),
    unitPrice: numeric({ precision: 10, scale: 2 }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.orderId, t.variantId] }),
    check("ck_order_item_quantity", sql`${t.quantity} > 0`),
    check("ck_order_item_price", sql`${t.unitPrice} >= 0`),
    index().on(t.variantId),
  ],
);

export const orderStatusHistory = pgTable(
  "order_status_history",
  {
    historyId: integer().primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer()
      .notNull()
      .references(() => customerOrder.orderId, { onDelete: "cascade" }),
    statusCode: varchar({ length: 20, enum: orderStatusCodes })
      .notNull()
      .references(() => orderStatus.statusCode, { onDelete: "restrict" }),
    changedBy: integer().references(() => account.accountId, { onDelete: "restrict" }),
    changedAt: timestamptz().notNull().defaultNow(),
    note: varchar({ length: 300 }),
  },
  (t) => [index().on(t.orderId), index().on(t.changedBy)],
);

export const payment = pgTable(
  "payment",
  {
    paymentId: integer().primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer()
      .notNull()
      .references(() => customerOrder.orderId, { onDelete: "restrict" }),
    method: varchar({ length: 12, enum: paymentMethods }).notNull(),
    status: varchar({ length: 10, enum: paymentStatuses }).notNull().default("PENDING"),
    amount: numeric({ precision: 10, scale: 2 }).notNull(),
    transactionRef: varchar({ length: 40 }).unique(),
    /** Last four digits of the card, or of the Whish phone number. Never the full number. */
    cardLast4: char({ length: 4 }),
    createdAt: timestamptz().notNull().defaultNow(),
    updatedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    check("ck_payment_method", sql`${t.method} in ('COD', 'ONLINE_SIM', 'WHISH_SIM')`),
    check("ck_payment_status", sql`${t.status} in ('PENDING', 'PAID', 'DECLINED', 'FAILED', 'REFUNDED')`),
    check("ck_payment_amount", sql`${t.amount} >= 0`),
    index().on(t.orderId),
  ],
);
