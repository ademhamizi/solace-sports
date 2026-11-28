import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { findResetTarget, requestPasswordReset, resetPassword } from "@/server/auth/recovery";
import { startSession, resumeSession } from "@/server/auth/sessions";
import { signIn } from "@/server/auth/sign-in";
import { digest } from "@/server/auth/tokens";
import { db } from "@/server/db";
import { passwordResetToken } from "@/server/db/schema";
import { sendMail } from "@/server/mail";
import { createAccount, meta, uniqueEmail } from "../helpers";

vi.mock("@/server/mail", () => ({ sendMail: vi.fn() }));

const mailed = vi.mocked(sendMail);

/** Asks for a reset and pulls the token out of the email that would have been sent. */
async function resetLinkFor(email: string) {
  mailed.mockClear();
  await requestPasswordReset(email, meta);
  const text = mailed.mock.calls[0]?.[0].text ?? "";
  return text.match(/reset-password\/([\w-]+)/)?.[1] ?? "";
}

beforeEach(() => mailed.mockClear());

describe("FR-SYS-04 password reset", () => {
  it("TC-SYS-04-01 behaves the same for known and unknown addresses, and only mails real accounts", async () => {
    const person = await createAccount();

    await expect(requestPasswordReset(uniqueEmail("nobody"), meta)).resolves.toBeUndefined();
    expect(mailed).not.toHaveBeenCalled();

    await expect(requestPasswordReset(person.email, meta)).resolves.toBeUndefined();
    expect(mailed).toHaveBeenCalledOnce();
    expect(mailed.mock.calls[0][0].to).toBe(person.email);
  });

  it("TC-SYS-04-02 lets a link be used once only", async () => {
    const person = await createAccount();
    const token = await resetLinkFor(person.email);

    expect(await resetPassword(token, "a brand new password", meta)).toEqual({ ok: true });
    expect((await resetPassword(token, "another new password", meta)).ok).toBe(false);
    expect((await signIn(person.email, "a brand new password", meta)).ok).toBe(true);
  });

  it("TC-SYS-04-03 expires a link after 30 minutes", async () => {
    const person = await createAccount();
    const token = await resetLinkFor(person.email);

    const [row] = await db
      .select()
      .from(passwordResetToken)
      .where(eq(passwordResetToken.tokenHash, digest(token)));
    const minutes = (row.expiresAt.getTime() - row.createdAt.getTime()) / 60_000;
    expect(Math.round(minutes)).toBe(30);

    await db
      .update(passwordResetToken)
      .set({ createdAt: new Date(Date.now() - 31 * 60_000), expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(passwordResetToken.tokenId, row.tokenId));
    expect(await findResetTarget(token)).toBeNull();
  });

  it("TC-SYS-04-04 stores only the SHA-256 hash of the token", async () => {
    const person = await createAccount();
    const token = await resetLinkFor(person.email);

    const rows = await db.select().from(passwordResetToken).where(eq(passwordResetToken.accountId, person.accountId));
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).toBe(digest(token));
    expect(rows[0].tokenHash).not.toContain(token);
  });

  it("replaces an older link when a new one is requested", async () => {
    const person = await createAccount();
    const first = await resetLinkFor(person.email);
    const second = await resetLinkFor(person.email);

    expect(await findResetTarget(first)).toBeNull();
    expect(await findResetTarget(second)).not.toBeNull();
  });

  it("applies the staff password length to staff resets", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    const token = await resetLinkFor(employee.email);

    const result = await resetPassword(token, "only12chars!", meta);
    expect(result).toMatchObject({ ok: false, fieldErrors: { password: expect.stringMatching(/15/) } });
  });

  it("signs the account out everywhere and lifts a lockout (TC-SYS-02-03)", async () => {
    const person = await createAccount();
    const session = await startSession(person.accountId, meta);
    for (let i = 0; i < 5; i++) await signIn(person.email, "wrong", meta);

    const token = await resetLinkFor(person.email);
    await resetPassword(token, "fresh start password", meta);

    expect(await resumeSession(session)).toBeNull();
    expect((await signIn(person.email, "fresh start password", meta)).ok).toBe(true);
  });
});
