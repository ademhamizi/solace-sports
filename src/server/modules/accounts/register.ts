import { eq } from "drizzle-orm";
import { z } from "zod";
import { hashPassword, passwordProblem } from "@/server/auth/password";
import { type RequestMeta, startSession } from "@/server/auth/sessions";
import { normalizeEmail } from "@/server/auth/tokens";
import { db } from "@/server/db";
import { isUniqueViolation } from "@/server/db/errors";
import { account, customer } from "@/server/db/schema";
import { recordAudit } from "@/server/modules/audit/record";
import type { Result } from "@/server/result";

const registration = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(100, "Use at most 100 characters."),
  email: z.email("Enter a valid email address.").max(254),
  password: z.string(),
});

export type Registration = z.input<typeof registration>;

const emailTaken = { ok: false, fieldErrors: { email: "This email address is already registered." } } as const;

/** Creates a customer account and signs it in (FR-CUS-01, FR-CUS-02). Staff accounts come from managers. */
export async function registerCustomer(input: Registration, meta: RequestMeta): Promise<Result<{ token: string }>> {
  const parsed = registration.safeParse({ ...input, email: normalizeEmail(input.email ?? "") });
  if (!parsed.success) {
    const fieldErrors = Object.fromEntries(parsed.error.issues.map((issue) => [issue.path[0], issue.message]));
    return { ok: false, fieldErrors };
  }

  const { fullName, email, password } = parsed.data;
  const problem = passwordProblem(password, "CUSTOMER");
  if (problem) return { ok: false, fieldErrors: { password: problem } };

  const [existing] = await db.select({ id: account.accountId }).from(account).where(eq(account.email, email));
  if (existing) return emailTaken;

  const passwordHash = await hashPassword(password);

  let accountId: number;
  try {
    accountId = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(account)
        .values({ roleCode: "CUSTOMER", fullName, email, passwordHash })
        .returning({ accountId: account.accountId });
      await tx.insert(customer).values({ customerId: created.accountId });
      return created.accountId;
    });
  } catch (error) {
    if (isUniqueViolation(error)) return emailTaken;
    throw error;
  }

  const token = await startSession(accountId, meta);
  await recordAudit({ event: "LOGIN", accountId, details: "New account", ipAddress: meta.ip });
  return { ok: true, token };
}
