import { eq } from "drizzle-orm";
import { db, type Executor } from "@/server/db";
import { account, type RoleCode, session } from "@/server/db/schema";
import { policy } from "./policy";
import { digest, newToken } from "./tokens";

export type RequestMeta = { ip: string | null; userAgent: string | null };

export type SessionAccount = {
  accountId: number;
  fullName: string;
  email: string;
  roleCode: RoleCode;
  idleMinutes: number;
};

export async function startSession(accountId: number, meta: RequestMeta) {
  const token = newToken();
  await db.insert(session).values({
    sessionId: digest(token),
    accountId,
    expiresAt: new Date(Date.now() + policy.session.maxHours * 3_600_000),
    ipAddress: meta.ip,
    userAgent: meta.userAgent?.slice(0, 255),
  });
  return token;
}

/**
 * Finds the account behind a session token and marks the session as used.
 * Ends the session instead when it is idle too long, past 12 hours, or the account is no longer active.
 */
export async function resumeSession(token: string): Promise<SessionAccount | null> {
  const sessionId = digest(token);
  const [row] = await db
    .select({
      accountId: account.accountId,
      fullName: account.fullName,
      email: account.email,
      roleCode: account.roleCode,
      status: account.status,
      lastSeenAt: session.lastSeenAt,
      expiresAt: session.expiresAt,
    })
    .from(session)
    .innerJoin(account, eq(account.accountId, session.accountId))
    .where(eq(session.sessionId, sessionId));

  if (!row) return null;

  const now = Date.now();
  const idleMinutes = policy.session.idleMinutes[row.roleCode];
  const idleFor = now - row.lastSeenAt.getTime();

  if (row.status !== "ACTIVE" || row.expiresAt.getTime() <= now || idleFor > idleMinutes * 60_000) {
    await db.delete(session).where(eq(session.sessionId, sessionId));
    return null;
  }

  await db
    .update(session)
    .set({ lastSeenAt: new Date(now) })
    .where(eq(session.sessionId, sessionId));

  return {
    accountId: row.accountId,
    fullName: row.fullName,
    email: row.email,
    roleCode: row.roleCode,
    idleMinutes,
  };
}

/** Ends one session and returns whose it was. */
export async function endSession(token: string) {
  const [ended] = await db
    .delete(session)
    .where(eq(session.sessionId, digest(token)))
    .returning({ accountId: session.accountId });
  return ended?.accountId ?? null;
}

export async function endAllSessions(accountId: number, executor: Executor = db) {
  await executor.delete(session).where(eq(session.accountId, accountId));
}
