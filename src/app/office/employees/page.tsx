import { UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { cx } from "@/lib/cx";
import { formatDate } from "@/lib/dates";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { delegablePermissions, listEmployees } from "@/server/modules/accounts/employees";
import { Pill } from "../products/section-tabs";

export const metadata: Metadata = { title: "Employees" };

/** Manager Workflow 3: every employee account, its status and its extra permissions (FR-MGR-11 to 15). */
export default async function EmployeesPage() {
  await requirePermission(Permission.ManageEmployees);
  const [people, grantable] = await Promise.all([listEmployees(), delegablePermissions()]);
  const describe = Object.fromEntries(grantable.map((p) => [p.code, p.description]));
  const active = people.filter((p) => p.status === "ACTIVE").length;

  return (
    <div className="max-w-5xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 animate-rise">
        <div>
          <p className="eyebrow text-mute">Staff</p>
          <h1 className="display mt-3 text-5xl sm:text-6xl">Employees</h1>
          <p className="mt-3 max-w-xl text-mute">
            Employees sign in through the same form as everyone else. They only get the employee role, plus any of the
            three extra permissions you grant them.
          </p>
        </div>
        <ButtonLink href="/office/employees/new" variant="ink">
          <UserPlus className="size-4" aria-hidden="true" /> Create employee
        </ButtonLink>
      </header>

      <p className="text-sm text-mute" role="status">
        {people.length} employee{people.length === 1 ? "" : "s"} · {active} active
      </p>

      {people.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line px-6 py-12 text-center">
          <p className="font-semibold">No employee accounts yet.</p>
          <p className="mt-1 text-sm text-mute">Create the first one to let staff process orders and stock.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line rounded-3xl border border-line bg-chalk">
          {people.map((person) => (
            <li key={person.accountId}>
              <Link
                href={`/office/employees/${person.accountId}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-4 hover:bg-paper/60"
              >
                <span className="min-w-0 flex-1">
                  <span className={cx("block font-semibold", person.status !== "ACTIVE" && "text-mute")}>
                    {person.fullName}
                  </span>
                  <span className="block text-sm text-mute">{person.email}</span>
                </span>
                <span className="flex flex-wrap gap-1.5">
                  {person.grants.map((code) => (
                    <span key={code} className="rounded-full bg-lime px-2.5 py-0.5 text-xs font-medium">
                      {describe[code] ?? code}
                    </span>
                  ))}
                </span>
                <span className="w-40 text-right text-xs text-mute">
                  {person.lastLoginAt ? `Last signed in ${formatDate(person.lastLoginAt)}` : "Never signed in"}
                </span>
                {person.status === "ACTIVE" ? <Pill tone="ok">Active</Pill> : <Pill tone="out">Disabled</Pill>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
