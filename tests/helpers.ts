import { and, desc, eq } from "drizzle-orm";
import { hashPassword } from "@/server/auth/password";
import { db } from "@/server/db";
import { account, type AccountStatus, auditLog, customer, type RoleCode, staff } from "@/server/db/schema";

export const meta = { ip: "127.0.0.1", userAgent: "vitest" };

let counter = 0;
export const uniqueEmail = (prefix = "user") => `${prefix}-${++counter}-${Date.now().toString(36)}@test.solace`;

export const STAFF_PASSWORD = "a long staff passphrase";
export const CUSTOMER_PASSWORD = "RunFast2026";

type NewAccount = { role?: RoleCode; status?: AccountStatus; password?: string; email?: string; fullName?: string };

export async function createAccount({ role = "CUSTOMER", status = "ACTIVE", ...rest }: NewAccount = {}) {
  const email = rest.email ?? uniqueEmail(role.toLowerCase());
  const password = rest.password ?? (role === "CUSTOMER" ? CUSTOMER_PASSWORD : STAFF_PASSWORD);

  const [created] = await db
    .insert(account)
    .values({
      roleCode: role,
      status,
      email,
      fullName: rest.fullName ?? "Test Person",
      passwordHash: await hashPassword(password),
    })
    .returning({ accountId: account.accountId });

  if (role === "CUSTOMER") await db.insert(customer).values({ customerId: created.accountId });
  else await db.insert(staff).values({ staffId: created.accountId });

  return { accountId: created.accountId, email, password, roleCode: role };
}

export async function auditFor(accountId: number, event?: string) {
  return db
    .select()
    .from(auditLog)
    .where(
      event ? and(eq(auditLog.accountId, accountId), eq(auditLog.eventType, event)) : eq(auditLog.accountId, accountId),
    )
    .orderBy(desc(auditLog.logId));
}

export const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);
