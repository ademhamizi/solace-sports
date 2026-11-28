import { eq, sql } from "drizzle-orm";
import { db, type Executor } from "@/server/db";
import { loginAttempt } from "@/server/db/schema";
import { policy } from "./policy";

const { maxFailures, minutes } = policy.lockout;

/** When the address is locked, the time the lock ends. Works for addresses with no account too. */
export async function lockedUntil(email: string): Promise<Date | null> {
  const [row] = await db
    .select({ lockedUntil: loginAttempt.lockedUntil })
    .from(loginAttempt)
    .where(eq(loginAttempt.email, email));

  return row?.lockedUntil && row.lockedUntil > new Date() ? row.lockedUntil : null;
}

/** Counts a failed sign-in. Returns the lock end when this failure was the one that locked it. */
export async function recordFailure(email: string): Promise<Date | null> {
  const reachesLimit = sql`${loginAttempt.failedCount} + 1 >= ${maxFailures}`;

  const [row] = await db
    .insert(loginAttempt)
    .values({ email, failedCount: 1, lastFailedAt: new Date() })
    .onConflictDoUpdate({
      target: loginAttempt.email,
      set: {
        failedCount: sql`case when ${reachesLimit} then 0 else ${loginAttempt.failedCount} + 1 end`,
        lockedUntil: sql`case when ${reachesLimit} then now() + make_interval(mins => ${minutes}) else ${loginAttempt.lockedUntil} end`,
        lastFailedAt: sql`now()`,
      },
    })
    .returning({ failedCount: loginAttempt.failedCount, lockedUntil: loginAttempt.lockedUntil });

  const justLocked = row.failedCount === 0 && row.lockedUntil !== null;
  return justLocked ? row.lockedUntil : null;
}

export async function clearFailures(email: string, executor: Executor = db) {
  await executor.delete(loginAttempt).where(eq(loginAttempt.email, email));
}
