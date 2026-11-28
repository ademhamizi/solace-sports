import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  char,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

export const roleCodes = ["CUSTOMER", "EMPLOYEE", "MANAGER"] as const;
export type RoleCode = (typeof roleCodes)[number];

export const accountStatuses = ["ACTIVE", "DISABLED", "CLOSED"] as const;
export type AccountStatus = (typeof accountStatuses)[number];

const timestamptz = () => timestamp({ withTimezone: true });

export const role = pgTable("role", {
  roleCode: varchar({ length: 20, enum: roleCodes }).primaryKey(),
  roleName: varchar({ length: 50 }).notNull(),
  description: varchar({ length: 255 }),
});

export const permission = pgTable("permission", {
  permissionCode: varchar({ length: 40 }).primaryKey(),
  description: varchar({ length: 255 }).notNull(),
  area: varchar({ length: 40 }).notNull(),
  isDelegable: boolean().notNull().default(false),
});

export const rolePermission = pgTable(
  "role_permission",
  {
    roleCode: varchar({ length: 20, enum: roleCodes })
      .notNull()
      .references(() => role.roleCode, { onDelete: "cascade" }),
    permissionCode: varchar({ length: 40 })
      .notNull()
      .references(() => permission.permissionCode, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.roleCode, t.permissionCode] }), index().on(t.permissionCode)],
);

export const account = pgTable(
  "account",
  {
    accountId: integer().primaryKey().generatedAlwaysAsIdentity(),
    roleCode: varchar({ length: 20, enum: roleCodes })
      .notNull()
      .references(() => role.roleCode, { onDelete: "restrict" }),
    fullName: varchar({ length: 100 }).notNull(),
    email: varchar({ length: 254 }).notNull().unique(),
    passwordHash: varchar({ length: 255 }).notNull(),
    status: varchar({ length: 10, enum: accountStatuses }).notNull().default("ACTIVE"),
    createdAt: timestamptz().notNull().defaultNow(),
    lastLoginAt: timestamptz(),
  },
  (t) => [
    check("ck_account_status", sql`${t.status} in ('ACTIVE', 'DISABLED', 'CLOSED')`),
    check("ck_account_email_lowercase", sql`${t.email} = lower(${t.email})`),
    index().on(t.roleCode),
  ],
);

export const customer = pgTable("customer", {
  customerId: integer()
    .primaryKey()
    .references(() => account.accountId, { onDelete: "cascade" }),
  phone: varchar({ length: 20 }),
});

export const staff = pgTable(
  "staff",
  {
    staffId: integer()
      .primaryKey()
      .references(() => account.accountId, { onDelete: "cascade" }),
    createdBy: integer().references((): AnyPgColumn => staff.staffId, { onDelete: "set null" }),
  },
  (t) => [index().on(t.createdBy)],
);

export const staffPermission = pgTable(
  "staff_permission",
  {
    staffId: integer()
      .notNull()
      .references(() => staff.staffId, { onDelete: "cascade" }),
    permissionCode: varchar({ length: 40 })
      .notNull()
      .references(() => permission.permissionCode, { onDelete: "restrict" }),
    grantedBy: integer()
      .notNull()
      .references(() => staff.staffId, { onDelete: "restrict" }),
    grantedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.staffId, t.permissionCode] }),
    index().on(t.permissionCode),
    index().on(t.grantedBy),
  ],
);

export const session = pgTable(
  "session",
  {
    sessionId: char({ length: 64 }).primaryKey(),
    accountId: integer()
      .notNull()
      .references(() => account.accountId, { onDelete: "cascade" }),
    createdAt: timestamptz().notNull().defaultNow(),
    lastSeenAt: timestamptz().notNull().defaultNow(),
    expiresAt: timestamptz().notNull(),
    ipAddress: varchar({ length: 45 }),
    userAgent: varchar({ length: 255 }),
  },
  (t) => [index().on(t.accountId)],
);

export const loginAttempt = pgTable(
  "login_attempt",
  {
    email: varchar({ length: 254 }).primaryKey(),
    failedCount: smallint().notNull().default(0),
    lockedUntil: timestamptz(),
    lastFailedAt: timestamptz(),
  },
  (t) => [check("ck_login_attempt_count", sql`${t.failedCount} >= 0`)],
);

export const passwordResetToken = pgTable(
  "password_reset_token",
  {
    tokenId: integer().primaryKey().generatedAlwaysAsIdentity(),
    accountId: integer()
      .notNull()
      .references(() => account.accountId, { onDelete: "cascade" }),
    tokenHash: char({ length: 64 }).notNull().unique(),
    createdAt: timestamptz().notNull().defaultNow(),
    expiresAt: timestamptz().notNull(),
    usedAt: timestamptz(),
  },
  (t) => [check("ck_password_reset_token_expiry", sql`${t.expiresAt} > ${t.createdAt}`), index().on(t.accountId)],
);
