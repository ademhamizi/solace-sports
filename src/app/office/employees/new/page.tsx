import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { minPasswordLength } from "@/server/auth/policy";
import { delegablePermissions } from "@/server/modules/accounts/employees";
import { CreateEmployeeForm } from "../employee-forms";

export const metadata: Metadata = { title: "Create employee" };

/** Manager Workflow 3, create. No one can register as an employee from the website (FR-EMP-02). */
export default async function NewEmployeePage() {
  await requirePermission(Permission.ManageEmployees);
  const grantable = await delegablePermissions();

  return (
    <div className="max-w-3xl space-y-8">
      <Link
        href="/office/employees"
        className="inline-flex items-center gap-1 text-sm font-medium text-mute hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden="true" /> Employees
      </Link>

      <header className="animate-rise">
        <p className="eyebrow text-mute">Staff</p>
        <h1 className="display mt-3 text-5xl">Create employee</h1>
        <p className="mt-3 text-mute">
          The account is active at once and signs in to the employee dashboard. The email must not belong to any other
          account.
        </p>
      </header>

      <section className="rounded-3xl border border-line bg-chalk p-6 sm:p-8">
        <CreateEmployeeForm
          grantable={grantable.map(({ code, description }) => ({ code, description }))}
          minLength={minPasswordLength("EMPLOYEE")}
        />
      </section>
    </div>
  );
}
