import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import { account, passwordResetToken, type RoleCode } from "@/server/db/schema";
import { env } from "@/server/env";
import { sendMail } from "@/server/mail";
import { recordAudit } from "@/server/modules/audit/record";
import type { Result } from "@/server/result";
import { clearFailures } from "./lockout";
import { hashPassword, passwordProblem } from "./password";
import { policy } from "./policy";
import { endAllSessions, type RequestMeta } from "./sessions";
import { digest, minutesFromNow, newToken, normalizeEmail } from "./tokens";

/**
 * Emails a single-use reset link (FR-SYS-04). Callers show the same confirmation
 * whether or not the address has an account.
 */
export async function requestPasswordReset(emailInput: string, meta: RequestMeta) {
  const email = normalizeEmail(emailInput);
  const [found] = await db
    .select({ accountId: account.accountId, fullName: account.fullName, status: account.status })
    .from(account)
    .where(eq(account.email, email));

  if (!found || found.status !== "ACTIVE") return;

  const token = newToken(32);
  await db.transaction(async (tx) => {
    await tx
      .update(passwordResetToken)
      .set({ usedAt: new Date() })
      .where(and(eq(passwordResetToken.accountId, found.accountId), isNull(passwordResetToken.usedAt)));
    await tx.insert(passwordResetToken).values({
      accountId: found.accountId,
      tokenHash: digest(token),
      expiresAt: minutesFromNow(policy.resetLinkMinutes),
    });
    await recordAudit({ event: "PASSWORD_RESET_REQUESTED", accountId: found.accountId, ipAddress: meta.ip }, tx);
  });

  const firstName = found.fullName.split(" ")[0];
  await sendMail({
    to: email,
    subject: "Reset your SOLACE SPORTS password",
    text: [
      `Hi ${firstName},`,
      `Use this link within ${policy.resetLinkMinutes} minutes to choose a new password:`,
      `${env.APP_URL}/reset-password/${token}`,
      "If you did not ask for this, ignore this email. Your password stays the same.",
    ].join("\n\n"),
  });
}

export type ResetTarget = { accountId: number; email: string; roleCode: RoleCode };

/** The account a reset link belongs to, if the link is unused, unexpired and the account is active. */
export async function findResetTarget(token: string): Promise<ResetTarget | null> {
  const [row] = await db
    .select({ accountId: account.accountId, email: account.email, roleCode: account.roleCode })
    .from(passwordResetToken)
    .innerJoin(account, eq(account.accountId, passwordResetToken.accountId))
    .where(
      and(
        eq(passwordResetToken.tokenHash, digest(token)),
        isNull(passwordResetToken.usedAt),
        gt(passwordResetToken.expiresAt, new Date()),
        eq(account.status, "ACTIVE"),
      ),
    );
  return row ?? null;
}

const expiredLink = "This reset link is invalid or has expired. Ask for a new one.";

export async function resetPassword(token: string, newPassword: string, meta: RequestMeta): Promise<Result> {
  const target = await findResetTarget(token);
  if (!target) return { ok: false, error: expiredLink };

  const problem = passwordProblem(newPassword, target.roleCode);
  if (problem) return { ok: false, fieldErrors: { password: problem } };

  const passwordHash = await hashPassword(newPassword);

  return db.transaction(async (tx) => {
    const claimed = await tx
      .update(passwordResetToken)
      .set({ usedAt: new Date() })
      .where(and(eq(passwordResetToken.tokenHash, digest(token)), isNull(passwordResetToken.usedAt)))
      .returning({ tokenId: passwordResetToken.tokenId });
    if (claimed.length === 0) return { ok: false, error: expiredLink };

    await tx.update(account).set({ passwordHash }).where(eq(account.accountId, target.accountId));
    await clearFailures(target.email, tx);
    await endAllSessions(target.accountId, tx);
    await recordAudit({ event: "PASSWORD_RESET", accountId: target.accountId, ipAddress: meta.ip }, tx);
    return { ok: true };
  });
}
