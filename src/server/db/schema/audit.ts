import { bigint, index, integer, jsonb, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";
import { account } from "./accounts";

export const auditLog = pgTable(
  "audit_log",
  {
    logId: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    accountId: integer().references(() => account.accountId, { onDelete: "restrict" }),
    eventType: varchar({ length: 40 }).notNull(),
    entityType: varchar({ length: 40 }),
    entityId: varchar({ length: 40 }),
    details: varchar({ length: 500 }),
    oldValue: jsonb(),
    newValue: jsonb(),
    ipAddress: varchar({ length: 45 }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.createdAt), index().on(t.eventType), index().on(t.accountId)],
);
