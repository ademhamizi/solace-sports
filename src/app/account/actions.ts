"use server";

import { redirect } from "next/navigation";
import { clearSessionCookie, requestMeta, requireViewer, setSessionCookie } from "@/server/auth/current";
import { changePassword, closeAccount } from "@/server/modules/accounts/security";
import { field, type FormState } from "@/lib/form-state";

export async function changePasswordAction(_: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const result = await changePassword(
    viewer,
    field(formData, "currentPassword"),
    field(formData, "newPassword"),
    await requestMeta(),
  );
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors };

  await setSessionCookie(result.token);
  return { notice: "Password changed. Every other device has been signed out." };
}

export async function closeAccountAction(_: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  if (field(formData, "confirm") !== "on") {
    return { fieldErrors: { confirm: "Tick the box to confirm you understand." } };
  }

  const result = await closeAccount(viewer, field(formData, "password"), await requestMeta());
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors };

  await clearSessionCookie();
  redirect("/?closed=1");
}
