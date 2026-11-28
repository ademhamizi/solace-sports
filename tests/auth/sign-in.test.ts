import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { signIn } from "@/server/auth/sign-in";
import { db } from "@/server/db";
import { auditLog, loginAttempt } from "@/server/db/schema";
import { auditFor, createAccount, meta, uniqueEmail } from "../helpers";

describe("FR-SYS-01 one sign-in for every account type", () => {
  it("TC-SYS-01-01 signs in customers, employees and managers through the same function", async () => {
    for (const role of ["CUSTOMER", "EMPLOYEE", "MANAGER"] as const) {
      const person = await createAccount({ role });
      const result = await signIn(person.email, person.password, meta);
      expect(result).toMatchObject({ ok: true, roleCode: role });
    }
  });

  it("TC-SYS-01-02 answers a wrong password and an unknown email the same way", async () => {
    const person = await createAccount();
    const wrongPassword = await signIn(person.email, "not the password", meta);
    const unknownEmail = await signIn(uniqueEmail("nobody"), "whatever it is", meta);

    expect(wrongPassword).toEqual({ ok: false, reason: "invalid" });
    expect(unknownEmail).toEqual(wrongPassword);
  });

  it("TC-SYS-01-03 refuses a disabled account even with the right password", async () => {
    const person = await createAccount({ role: "EMPLOYEE", status: "DISABLED" });
    expect(await signIn(person.email, person.password, meta)).toEqual({ ok: false, reason: "invalid" });
  });

  it("ignores case and surrounding spaces in the email", async () => {
    const person = await createAccount();
    const result = await signIn(`  ${person.email.toUpperCase()} `, person.password, meta);
    expect(result.ok).toBe(true);
  });
});

describe("FR-SYS-02 lockout after repeated failures", () => {
  const failFiveTimes = async (email: string) => {
    for (let i = 0; i < 5; i++) await signIn(email, `wrong ${i}`, meta);
  };

  it("TC-SYS-02-01 blocks the address for 15 minutes after five failures, even with the right password", async () => {
    const person = await createAccount();
    await failFiveTimes(person.email);

    const result = await signIn(person.email, person.password, meta);
    expect(result.ok).toBe(false);
    if (result.ok || result.reason !== "locked") throw new Error("expected a lock");

    const minutes = (result.until.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(14);
    expect(minutes).toBeLessThanOrEqual(15);
    expect(await auditFor(person.accountId, "LOCKOUT")).toHaveLength(1);
  });

  it("TC-SYS-02-02 blocks an address that has no account too", async () => {
    const email = uniqueEmail("ghost");
    await failFiveTimes(email);

    expect(await signIn(email, "anything", meta)).toMatchObject({ ok: false, reason: "locked" });
    const lockouts = await db.select().from(auditLog).where(eq(auditLog.details, email));
    expect(lockouts.some((row) => row.eventType === "LOCKOUT")).toBe(true);
  });

  it("TC-SYS-02-03 only counts consecutive failures: a successful sign-in clears the count", async () => {
    const person = await createAccount();
    for (let i = 0; i < 4; i++) await signIn(person.email, "wrong", meta);
    expect((await signIn(person.email, person.password, meta)).ok).toBe(true);

    for (let i = 0; i < 4; i++) await signIn(person.email, "wrong", meta);
    expect((await signIn(person.email, person.password, meta)).ok).toBe(true);
  });

  it("lets the address in again once the 15 minutes are over", async () => {
    const person = await createAccount();
    await failFiveTimes(person.email);
    await db
      .update(loginAttempt)
      .set({ lockedUntil: new Date(Date.now() - 1000) })
      .where(eq(loginAttempt.email, person.email));

    expect((await signIn(person.email, person.password, meta)).ok).toBe(true);
  });
});

describe("FR-SYS-08 sign-in events", () => {
  it("TC-SYS-08-01 records successful and failed sign-ins with the address used", async () => {
    const person = await createAccount();
    await signIn(person.email, "wrong", meta);
    await signIn(person.email, person.password, meta);

    const events = (await auditFor(person.accountId)).map((row) => row.eventType);
    expect(events).toEqual(["LOGIN", "LOGIN_FAILED"]);
    expect((await auditFor(person.accountId, "LOGIN_FAILED"))[0]).toMatchObject({
      details: person.email,
      ipAddress: meta.ip,
    });
  });
});
