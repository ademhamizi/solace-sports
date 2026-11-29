import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { hashPassword, passwordProblem } from "@/server/auth/password";
import type { PermissionCode } from "@/server/auth/permissions";
import { normalizeEmail } from "@/server/auth/tokens";
import { type Actor, db, withActor } from "@/server/db";
import { isUniqueViolation } from "@/server/db/errors";
import { account, type AccountStatus, permission, session, staff, staffPermission } from "@/server/db/schema";
import type { Result } from "@/server/result";

/**
 * Employee accounts and their extra permissions (Phase III Table 9, "Accounts and permissions"):
 * create (FR-MGR-11), edit and disable (FR-MGR-12, FR-MGR-13), and grant or withdraw only the
 * permissions marked Grant in Table 2 (FR-MGR-14, FR-MGR-15, FR-SYS-07).
 *
 * The database backs every rule: a grant trigger refuses non-delegable permissions, inactive
 * employees and non-managers, and audit triggers record grants, withdrawals and status changes.
 */

const details = z.object({
  fullName: z.string().trim().min(1, "Enter the employee's full name.").max(100, "Use at most 100 characters."),
  email: z.email("Enter a valid email address, like name@solacesports.com.").max(254, "Use at most 254 characters."),
});

export type EmployeeDetails = z.input<typeof details>;

const emailTaken = {
  ok: false,
  fieldErrors: { email: "This email address is already used by another account." },
} as const;

function check(input: EmployeeDetails) {
  const parsed = details.safeParse({ ...input, email: normalizeEmail(input.email ?? "") });
  if (parsed.success) return { values: parsed.data } as const;
  const fieldErrors: Record<string, string> = {};
  for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
  return { failure: { ok: false, fieldErrors } as const };
}

async function emailInUse(email: string, exceptId?: number) {
  const [row] = await db
    .select({ id: account.accountId })
    .from(account)
    .where(and(eq(account.email, email), exceptId ? ne(account.accountId, exceptId) : undefined));
  return !!row;
}

/** The permissions a manager may hand to one employee: the Grant rows of Table 2 (Appendix D). */
export async function delegablePermissions() {
  const rows = await db
    .select({ code: permission.permissionCode, description: permission.description })
    .from(permission)
    .where(eq(permission.isDelegable, true))
    .orderBy(asc(permission.description));
  return rows.map((row) => ({ ...row, code: row.code as PermissionCode }));
}

/** Keeps only codes that may be delegated; anything else in the request is refused outright. */
async function checkGrantable(codes: string[]): Promise<Result<{ codes: PermissionCode[] }>> {
  const unique = [...new Set(codes)];
  if (unique.length === 0) return { ok: true, codes: [] };
  const allowed = new Set((await delegablePermissions()).map((p) => p.code as string));
  const refused = unique.filter((code) => !allowed.has(code));
  if (refused.length) {
    return { ok: false, error: `Only Grant permissions can be given to an employee. Refused: ${refused.join(", ")}.` };
  }
  return { ok: true, codes: unique as PermissionCode[] };
}

/**
 * Creates an active employee account with its first Grant permissions, if any (FR-MGR-11).
 * Staff passwords need at least 15 characters (FR-SYS-03). Only managers reach this: no one
 * can sign up as an employee from the website (FR-EMP-02).
 */
export async function createEmployee(
  manager: Actor,
  input: EmployeeDetails & { password: string; grants: string[] },
): Promise<Result<{ accountId: number }>> {
  const checked = check(input);
  if (checked.failure) return checked.failure;
  const { fullName, email } = checked.values;

  const problem = passwordProblem(input.password ?? "", "EMPLOYEE");
  if (problem) return { ok: false, fieldErrors: { password: problem } };

  const grantable = await checkGrantable(input.grants);
  if (!grantable.ok) return grantable;

  if (await emailInUse(email)) return emailTaken;
  const passwordHash = await hashPassword(input.password);

  try {
    const accountId = await withActor(manager, async (tx) => {
      const [created] = await tx
        .insert(account)
        .values({ roleCode: "EMPLOYEE", fullName, email, passwordHash })
        .returning({ accountId: account.accountId });
      await tx.insert(staff).values({ staffId: created.accountId, createdBy: manager.accountId });
      if (grantable.codes.length) {
        await tx.insert(staffPermission).values(
          grantable.codes.map((code) => ({
            staffId: created.accountId,
            permissionCode: code,
            grantedBy: manager.accountId,
          })),
        );
      }
      return created.accountId;
    });
    return { ok: true, accountId };
  } catch (error) {
    if (isUniqueViolation(error)) return emailTaken;
    throw error;
  }
}

/** The employee as a manager sees them, or null if the id is not an employee account. */
async function findEmployee(accountId: number) {
  const [row] = await db
    .select({ accountId: account.accountId, status: account.status })
    .from(account)
    .where(and(eq(account.accountId, accountId), eq(account.roleCode, "EMPLOYEE")));
  return row ?? null;
}

const notFound = { ok: false, error: "We could not find that employee." } as const;

/** Changes an employee's name and email (FR-MGR-12). The email must stay unique. */
export async function updateEmployee(manager: Actor, accountId: number, input: EmployeeDetails): Promise<Result> {
  const checked = check(input);
  if (checked.failure) return checked.failure;
  const { fullName, email } = checked.values;

  const employee = await findEmployee(accountId);
  if (!employee || employee.status === "CLOSED") return notFound;
  if (await emailInUse(email, accountId)) return emailTaken;

  try {
    await withActor(manager, (tx) =>
      tx.update(account).set({ fullName, email }).where(eq(account.accountId, accountId)),
    );
  } catch (error) {
    if (isUniqueViolation(error)) return emailTaken;
    throw error;
  }
  return { ok: true };
}

/**
 * Disables an employee or makes them active again (FR-MGR-12). Disabling also ends every
 * session they have open, so the change takes effect at once (FR-MGR-13). The database
 * writes the status change to the audit log with the manager's name.
 */
export async function setEmployeeStatus(
  manager: Actor,
  accountId: number,
  status: Extract<AccountStatus, "ACTIVE" | "DISABLED">,
): Promise<Result> {
  const employee = await findEmployee(accountId);
  if (!employee || employee.status === "CLOSED") return notFound;
  if (employee.status === status) return { ok: true };

  await withActor(manager, async (tx) => {
    await tx.update(account).set({ status }).where(eq(account.accountId, accountId));
    if (status === "DISABLED") await tx.delete(session).where(eq(session.accountId, accountId));
  });
  return { ok: true };
}

/**
 * Sets an employee's Grant permissions to exactly `codes`: new ones are granted, missing
 * ones withdrawn (FR-MGR-14). Each change is logged with the manager and the time
 * (FR-MGR-15). Only active employees can receive permissions (FR-SYS-07).
 */
export async function setGrants(
  manager: Actor,
  accountId: number,
  codes: string[],
): Promise<Result<{ granted: PermissionCode[]; withdrawn: PermissionCode[] }>> {
  const employee = await findEmployee(accountId);
  if (!employee) return notFound;

  const grantable = await checkGrantable(codes);
  if (!grantable.ok) return grantable;

  const current = (
    await db
      .select({ code: staffPermission.permissionCode })
      .from(staffPermission)
      .where(eq(staffPermission.staffId, accountId))
  ).map((row) => row.code as PermissionCode);

  const granted = grantable.codes.filter((code) => !current.includes(code));
  const withdrawn = current.filter((code) => !grantable.codes.includes(code));

  if (granted.length && employee.status !== "ACTIVE") {
    return { ok: false, error: "Permissions can only be given to active employees. Make the account active first." };
  }

  await withActor(manager, async (tx) => {
    if (withdrawn.length) {
      await tx
        .delete(staffPermission)
        .where(and(eq(staffPermission.staffId, accountId), inArray(staffPermission.permissionCode, withdrawn)));
    }
    if (granted.length) {
      await tx
        .insert(staffPermission)
        .values(granted.map((code) => ({ staffId: accountId, permissionCode: code, grantedBy: manager.accountId })));
    }
  });
  return { ok: true, granted, withdrawn };
}

const grantor = alias(account, "grantor");

/** Every employee with their status and the permissions a manager granted them. */
export async function listEmployees() {
  const people = await db
    .select({
      accountId: account.accountId,
      fullName: account.fullName,
      email: account.email,
      status: account.status,
      createdAt: account.createdAt,
      lastLoginAt: account.lastLoginAt,
    })
    .from(account)
    .where(and(eq(account.roleCode, "EMPLOYEE"), ne(account.status, "CLOSED")))
    .orderBy(asc(account.status), asc(account.fullName));

  const grants = people.length
    ? await db
        .select({ staffId: staffPermission.staffId, code: staffPermission.permissionCode })
        .from(staffPermission)
        .where(
          inArray(
            staffPermission.staffId,
            people.map((p) => p.accountId),
          ),
        )
    : [];

  return people.map((person) => ({
    ...person,
    grants: grants.filter((g) => g.staffId === person.accountId).map((g) => g.code as PermissionCode),
  }));
}

export type EmployeeRow = Awaited<ReturnType<typeof listEmployees>>[number];

/** One employee with who created the account and who granted each permission, and when. */
export async function getEmployee(accountId: number) {
  const creator = alias(account, "creator");
  const [person] = await db
    .select({
      accountId: account.accountId,
      fullName: account.fullName,
      email: account.email,
      status: account.status,
      createdAt: account.createdAt,
      lastLoginAt: account.lastLoginAt,
      createdBy: creator.fullName,
    })
    .from(account)
    .innerJoin(staff, eq(staff.staffId, account.accountId))
    .leftJoin(creator, eq(creator.accountId, staff.createdBy))
    .where(and(eq(account.accountId, accountId), eq(account.roleCode, "EMPLOYEE")));
  if (!person || person.status === "CLOSED") return null;

  const grants = await db
    .select({
      code: staffPermission.permissionCode,
      description: permission.description,
      grantedBy: grantor.fullName,
      grantedAt: staffPermission.grantedAt,
    })
    .from(staffPermission)
    .innerJoin(permission, eq(permission.permissionCode, staffPermission.permissionCode))
    .innerJoin(grantor, eq(grantor.accountId, staffPermission.grantedBy))
    .where(eq(staffPermission.staffId, accountId))
    .orderBy(asc(permission.description));

  return { ...person, grants: grants.map((g) => ({ ...g, code: g.code as PermissionCode })) };
}

export type EmployeeDetailsView = NonNullable<Awaited<ReturnType<typeof getEmployee>>>;
