"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { createEmployee, setEmployeeStatus, setGrants, updateEmployee } from "@/server/modules/accounts/employees";
import { field, type FormState } from "@/lib/form-state";

// Only a manager holds MANAGE_EMPLOYEES. Anyone else posting here directly is refused
// with 403 and the attempt is logged (FR-SYS-06), whatever the menu showed them.
const requireEmployeeManager = () => requirePermission(Permission.ManageEmployees);

const whole = (value: string) => (/^\d{1,9}$/.test(value) ? Number(value) : null);
const grantsOf = (formData: FormData) => formData.getAll("grants").map(String);

/** Manager Workflow 3, create: details, a first password and any Grant permissions (FR-MGR-11). */
export async function createEmployeeAction(_: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireEmployeeManager();
  const input = { fullName: field(formData, "fullName"), email: field(formData, "email") };
  const grants = grantsOf(formData);

  const result = await createEmployee(viewer, { ...input, password: field(formData, "password"), grants });
  if (!result.ok) {
    return { error: result.error, fieldErrors: result.fieldErrors, values: { ...input, grants: grants.join(",") } };
  }

  revalidatePath("/office/employees");
  redirect(`/office/employees/${result.accountId}?saved=created`);
}

/** Manager Workflow 3, edit: name and email (FR-MGR-12). */
export async function updateEmployeeAction(_: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireEmployeeManager();
  const accountId = whole(field(formData, "accountId"));
  if (accountId === null) return { error: "We could not find that employee." };

  const input = { fullName: field(formData, "fullName"), email: field(formData, "email") };
  const result = await updateEmployee(viewer, accountId, input);
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values: input };

  revalidatePath("/office/employees", "layout");
  return { notice: "Details saved." };
}

/** Grant or withdraw the three delegable permissions (FR-MGR-14, FR-MGR-15). */
export async function setGrantsAction(_: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireEmployeeManager();
  const accountId = whole(field(formData, "accountId"));
  if (accountId === null) return { error: "We could not find that employee." };

  const result = await setGrants(viewer, accountId, grantsOf(formData));
  if (!result.ok) return { error: result.error };

  revalidatePath("/office/employees", "layout");
  const changes = result.granted.length + result.withdrawn.length;
  return {
    notice:
      changes === 0
        ? "Nothing changed."
        : `Saved: ${result.granted.length} granted, ${result.withdrawn.length} withdrawn. Each change is in the audit log with your name.`,
  };
}

/** Disable or reactivate the account (FR-MGR-12, FR-MGR-13). */
export async function employeeStatusAction(formData: FormData) {
  const viewer = await requireEmployeeManager();
  const accountId = whole(field(formData, "accountId"));
  if (accountId === null) redirect("/office/employees");

  const status = field(formData, "intent") === "activate" ? "ACTIVE" : "DISABLED";
  const result = await setEmployeeStatus(viewer, accountId, status);

  revalidatePath("/office/employees", "layout");
  if (!result.ok) redirect(`/office/employees/${accountId}?error=${encodeURIComponent(result.error ?? "")}`);
  redirect(`/office/employees/${accountId}?saved=${status === "ACTIVE" ? "activated" : "disabled"}`);
}
