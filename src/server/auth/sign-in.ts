import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import { account, type RoleCode } from "@/server/db/schema";
import { recordAudit } from "@/server/modules/audit/record";
import { clearFailures, lockedUntil, recordFailure } from "./lockout";
import { decoyPasswordHash, verifyPassword } from "./password";
import { endSession, type RequestMeta, startSession } from "./sessions";
import { normalizeEmail } from "./tokens";

export type SignInResult =
  | { ok: true; token: string; roleCode: RoleCode }
  | { ok: false; reason: "invalid" }
  | { ok: false; reason: "locked"; until: Date };

/**
 * One sign-in path for every account type (FR-SYS-01). Unknown emails, wrong passwords and
 * disabled accounts get the same answer, and five misses lock the address (FR-SYS-02).
 */
export async function signIn(emailInput: string, password: string, meta: RequestMeta): Promise<SignInResult> {
  const email = normalizeEmail(emailInput);
  const audit = { details: email, ipAddress: meta.ip };

  const lockEnds = await lockedUntil(email);
  if (lockEnds) {
    await recordAudit({ event: "LOGIN_FAILED", ...audit, details: `${email} (locked)` });
    return { ok: false, reason: "locked", until: lockEnds };
  }

  const [found] = await db
    .select({
      accountId: account.accountId,
      roleCode: account.roleCode,
      status: account.status,
      passwordHash: account.passwordHash,
    })
    .from(account)
    .where(eq(account.email, email));

  const passwordMatches = await verifyPassword(found?.passwordHash ?? (await decoyPasswordHash()), password);

  if (!found || !passwordMatches || found.status !== "ACTIVE") {
    const lockedNow = await recordFailure(email);
    await recordAudit({ event: "LOGIN_FAILED", accountId: found?.accountId, ...audit });
    if (lockedNow) {
      await recordAudit({ event: "LOCKOUT", accountId: found?.accountId, ...audit });
      return { ok: false, reason: "locked", until: lockedNow };
    }
    return { ok: false, reason: "invalid" };
  }

  await clearFailures(email);
  await db.update(account).set({ lastLoginAt: new Date() }).where(eq(account.accountId, found.accountId));
  const token = await startSession(found.accountId, meta);
  await recordAudit({ event: "LOGIN", accountId: found.accountId, ipAddress: meta.ip });

  return { ok: true, token, roleCode: found.roleCode };
}

export async function signOut(token: string, meta: RequestMeta) {
  const accountId = await endSession(token);
  if (accountId) await recordAudit({ event: "LOGOUT", accountId, ipAddress: meta.ip });
}
