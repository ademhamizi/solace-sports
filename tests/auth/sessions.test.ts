import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { endAllSessions, resumeSession, startSession } from "@/server/auth/sessions";
import { signIn, signOut } from "@/server/auth/sign-in";
import { digest } from "@/server/auth/tokens";
import { db } from "@/server/db";
import { account, session } from "@/server/db/schema";
import { auditFor, createAccount, meta, minutesAgo } from "../helpers";

const idleFor = (token: string, minutes: number) =>
  db
    .update(session)
    .set({ lastSeenAt: minutesAgo(minutes) })
    .where(eq(session.sessionId, digest(token)));

describe("FR-SYS-05 sessions", () => {
  it("TC-SYS-05-01 issues a new random 128-bit identifier at each sign-in and stores only its hash", async () => {
    const person = await createAccount();
    const first = await signIn(person.email, person.password, meta);
    const second = await signIn(person.email, person.password, meta);
    if (!first.ok || !second.ok) throw new Error("sign-in failed");

    expect(Buffer.from(first.token, "base64url")).toHaveLength(16);
    expect(first.token).not.toBe(second.token);

    const rows = await db.select().from(session).where(eq(session.accountId, person.accountId));
    expect(rows.map((row) => row.sessionId).sort()).toEqual([digest(first.token), digest(second.token)].sort());
  });

  it("TC-SYS-05-02 ends customer sessions after 30 idle minutes and staff sessions after 15", async () => {
    const customer = await createAccount();
    const employee = await createAccount({ role: "EMPLOYEE" });

    const customerActive = await startSession(customer.accountId, meta);
    const customerIdle = await startSession(customer.accountId, meta);
    const staffActive = await startSession(employee.accountId, meta);
    const staffIdle = await startSession(employee.accountId, meta);

    await idleFor(customerActive, 29);
    await idleFor(customerIdle, 31);
    await idleFor(staffActive, 14);
    await idleFor(staffIdle, 16);

    expect(await resumeSession(customerActive)).toMatchObject({ accountId: customer.accountId, idleMinutes: 30 });
    expect(await resumeSession(customerIdle)).toBeNull();
    expect(await resumeSession(staffActive)).toMatchObject({ accountId: employee.accountId, idleMinutes: 15 });
    expect(await resumeSession(staffIdle)).toBeNull();
  });

  it("TC-SYS-05-03 ends every session 12 hours after sign-in, even an active one", async () => {
    const person = await createAccount();
    const token = await startSession(person.accountId, meta);

    const [row] = await db
      .select()
      .from(session)
      .where(eq(session.sessionId, digest(token)));
    expect((row.expiresAt.getTime() - row.createdAt.getTime()) / 3_600_000).toBeCloseTo(12, 1);

    await db
      .update(session)
      .set({ expiresAt: minutesAgo(1) })
      .where(eq(session.sessionId, digest(token)));
    expect(await resumeSession(token)).toBeNull();
  });

  it("TC-SYS-05-04 ends the session on the server at sign-out", async () => {
    const person = await createAccount();
    const token = await startSession(person.accountId, meta);

    await signOut(token, meta);

    expect(await resumeSession(token)).toBeNull();
    expect(await auditFor(person.accountId, "LOGOUT")).toHaveLength(1);
  });

  it("refuses the session of an account that was disabled after signing in (FR-MGR-13)", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    const token = await startSession(employee.accountId, meta);

    await db.update(account).set({ status: "DISABLED" }).where(eq(account.accountId, employee.accountId));
    expect(await resumeSession(token)).toBeNull();
  });

  it("keeps an active session alive by moving its last-seen time forward", async () => {
    const person = await createAccount();
    const token = await startSession(person.accountId, meta);
    await idleFor(token, 20);

    await resumeSession(token);
    const [row] = await db
      .select()
      .from(session)
      .where(eq(session.sessionId, digest(token)));
    expect(Date.now() - row.lastSeenAt.getTime()).toBeLessThan(5_000);
  });

  it("can end all of an account's sessions at once", async () => {
    const person = await createAccount();
    const tokens = [await startSession(person.accountId, meta), await startSession(person.accountId, meta)];

    await endAllSessions(person.accountId);
    for (const token of tokens) expect(await resumeSession(token)).toBeNull();
  });
});
