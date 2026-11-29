import { ChevronLeft, KeyRound, Power, ScrollText, UserX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Notice } from "@/components/ui/notice";
import { formatDate, formatTime } from "@/lib/dates";
import { can, requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { delegablePermissions, getEmployee } from "@/server/modules/accounts/employees";
import { Pill } from "../../products/section-tabs";
import { employeeStatusAction } from "../actions";
import { EmployeeDetailsForm, GrantsForm } from "../employee-forms";

export const metadata: Metadata = { title: "Employee" };

const savedMessage: Record<string, string> = {
  created: "Account created. The employee can sign in now.",
  disabled: "Account disabled. The employee was signed out everywhere and can no longer sign in.",
  activated: "Account active again. The employee can sign in.",
};

/** Manager Workflow 3 for one employee: details, permissions and status (FR-MGR-12 to FR-MGR-15). */
export default async function EmployeePage({ params, searchParams }: PageProps<"/office/employees/[id]">) {
  const viewer = await requirePermission(Permission.ManageEmployees);

  const [{ id }, query] = await Promise.all([params, searchParams]);
  const accountId = /^\d{1,9}$/.test(id) ? Number(id) : null;
  const [person, grantable] = await Promise.all([
    accountId === null ? null : getEmployee(accountId),
    delegablePermissions(),
  ]);
  if (!person) notFound();

  const active = person.status === "ACTIVE";
  const saved = typeof query.saved === "string" ? savedMessage[query.saved] : undefined;
  const error = typeof query.error === "string" ? query.error : undefined;
  const auditHref = `/office/audit-log?kind=permission&q=${encodeURIComponent(person.fullName)}`;

  return (
    <div className="max-w-4xl space-y-8">
      <Link
        href="/office/employees"
        className="inline-flex items-center gap-1 text-sm font-medium text-mute hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden="true" /> Employees
      </Link>

      <header className="animate-rise">
        <p className="eyebrow text-mute">Employee #{person.accountId}</p>
        <h1 className="display mt-3 text-5xl">{person.fullName}</h1>
        <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-mute">
          {active ? <Pill tone="ok">Active</Pill> : <Pill tone="out">Disabled</Pill>}
          <span>
            Created {formatDate(person.createdAt)}
            {person.createdBy && ` by ${person.createdBy}`}
          </span>
          <span>·</span>
          <span>{person.lastLoginAt ? `Last signed in ${formatDate(person.lastLoginAt)}` : "Never signed in"}</span>
        </p>
      </header>

      {saved && <Notice tone="success">{saved}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      <section aria-labelledby="details-title" className="rounded-3xl border border-line bg-chalk p-6 sm:p-8">
        <h2 id="details-title" className="mb-6 text-xl font-bold">
          Details
        </h2>
        <EmployeeDetailsForm accountId={person.accountId} fullName={person.fullName} email={person.email} />
      </section>

      <section aria-labelledby="grants-title" className="rounded-3xl border border-line bg-chalk p-6 sm:p-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="grants-title" className="text-xl font-bold">
              Permissions
            </h2>
            <p className="mt-1 max-w-xl text-sm text-mute">
              Every employee can view and process orders and check stock. You can add only these three; managing
              products, employees and the audit log always stay with managers.
            </p>
          </div>
          {can(viewer, Permission.ViewAuditLog) && (
            <Link
              href={auditHref}
              className="flex items-center gap-1.5 rounded-full border border-line px-3.5 py-2 text-sm font-medium hover:bg-paper"
            >
              <ScrollText className="size-4" aria-hidden="true" /> Permission history
            </Link>
          )}
        </div>

        {person.grants.length > 0 && (
          <ul className="mb-6 space-y-2">
            {person.grants.map((grant) => (
              <li key={grant.code} className="flex flex-wrap items-center gap-2 text-sm">
                <KeyRound className="size-4" aria-hidden="true" />
                <span className="font-semibold">{grant.description}</span>
                <span className="text-mute">
                  granted by {grant.grantedBy} on {formatDate(grant.grantedAt)} at {formatTime(grant.grantedAt)}
                </span>
              </li>
            ))}
          </ul>
        )}

        <GrantsForm
          accountId={person.accountId}
          grantable={grantable.map(({ code, description }) => ({ code, description }))}
          current={person.grants.map((g) => g.code)}
          active={active}
        />
      </section>

      <section aria-labelledby="status-title" className="rounded-3xl border border-line bg-chalk p-6 sm:p-8">
        <h2 id="status-title" className="text-xl font-bold">
          {active ? "Disable account" : "Reactivate account"}
        </h2>
        <p className="mt-1 text-sm text-mute">
          {active
            ? "A disabled employee is signed out at once and cannot sign in again. Their history stays in the orders and the audit log."
            : "The employee will be able to sign in again with their current password."}
        </p>
        <form action={employeeStatusAction} className="mt-5">
          <input type="hidden" name="accountId" value={person.accountId} />
          {active ? (
            <button
              name="intent"
              value="disable"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-danger px-5 text-sm font-semibold text-white hover:bg-danger/90"
            >
              <UserX className="size-4" aria-hidden="true" /> Disable account
            </button>
          ) : (
            <button
              name="intent"
              value="activate"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-chalk hover:bg-ink-3"
            >
              <Power className="size-4" aria-hidden="true" /> Reactivate account
            </button>
          )}
        </form>
      </section>
    </div>
  );
}
