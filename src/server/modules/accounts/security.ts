import { eq } from "drizzle-orm";
import { hashPassword, passwordProblem, verifyPassword } from "@/server/auth/password";
import { endAllSessions, type RequestMeta, type SessionAccount, startSession } from "@/server/auth/sessions";
import { db } from "@/server/db";
import { account, address, cart, customer, kit, wishlistItem } from "@/server/db/schema";
import { recordAudit } from "@/server/modules/audit/record";
import type { Result } from "@/server/result";

async function passwordIsCorrect(accountId: number, password: string) {
  const [row] = await db
    .select({ passwordHash: account.passwordHash })
    .from(account)
    .where(eq(account.accountId, accountId));
  return row ? verifyPassword(row.passwordHash, password) : false;
}

/**
 * Changes the password after checking the current one (FR-CUS-07, FR-EMP-05).
 * Every other session ends, and the caller gets a fresh one.
 */
export async function changePassword(
  viewer: Pick<SessionAccount, "accountId" | "roleCode">,
  currentPassword: string,
  newPassword: string,
  meta: RequestMeta,
): Promise<Result<{ token: string }>> {
  if (!(await passwordIsCorrect(viewer.accountId, currentPassword))) {
    return { ok: false, fieldErrors: { currentPassword: "Your current password is not correct." } };
  }

  const problem = passwordProblem(newPassword, viewer.roleCode);
  if (problem) return { ok: false, fieldErrors: { newPassword: problem } };
  if (newPassword === currentPassword) {
    return { ok: false, fieldErrors: { newPassword: "Choose a password you are not using now." } };
  }

  const passwordHash = await hashPassword(newPassword);
  await db.transaction(async (tx) => {
    await tx.update(account).set({ passwordHash }).where(eq(account.accountId, viewer.accountId));
    await endAllSessions(viewer.accountId, tx);
    await recordAudit({ event: "PASSWORD_CHANGED", accountId: viewer.accountId, ipAddress: meta.ip }, tx);
  });

  return { ok: true, token: await startSession(viewer.accountId, meta) };
}

/**
 * Closes a customer account (FR-CUS-56, FR-SYS-10): sessions end, sign-in stops working and
 * personal data is removed. Orders and payments stay, linked to an anonymous account.
 */
export async function closeAccount(
  viewer: Pick<SessionAccount, "accountId" | "roleCode">,
  password: string,
  meta: RequestMeta,
): Promise<Result> {
  if (viewer.roleCode !== "CUSTOMER") {
    return { ok: false, error: "Staff accounts are disabled by a manager instead." };
  }
  if (!(await passwordIsCorrect(viewer.accountId, password))) {
    return { ok: false, fieldErrors: { password: "Your password is not correct." } };
  }

  const id = viewer.accountId;
  await db.transaction(async (tx) => {
    await tx
      .update(account)
      .set({
        status: "CLOSED",
        fullName: "Closed account",
        email: `closed-${id}@accounts.invalid`,
        passwordHash: "!",
      })
      .where(eq(account.accountId, id));
    await tx.update(customer).set({ phone: null }).where(eq(customer.customerId, id));
    await tx.delete(address).where(eq(address.customerId, id));
    await tx.delete(wishlistItem).where(eq(wishlistItem.customerId, id));
    await tx.delete(kit).where(eq(kit.customerId, id));
    await tx.delete(cart).where(eq(cart.customerId, id));
    await endAllSessions(id, tx);
    await recordAudit({ event: "ACCOUNT_CLOSED", accountId: id, ipAddress: meta.ip }, tx);
  });

  return { ok: true };
}
