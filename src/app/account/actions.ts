"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  clearSessionCookie,
  requestMeta,
  requirePermission,
  requireViewer,
  setSessionCookie,
} from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { deleteAddress, saveAddress, setDefaultAddress, updateProfile } from "@/server/modules/accounts/profile";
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

/** Profile and addresses belong to customer accounts; staff details are managed in the back office. */
async function requireCustomer() {
  const viewer = await requirePermission(Permission.ManageOwnAccount);
  if (viewer.roleCode !== "CUSTOMER") redirect("/account");
  return viewer;
}

const whole = (value: string) => (/^\d{1,9}$/.test(value) ? Number(value) : null);

export async function updateProfileAction(_: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireCustomer();
  const input = {
    fullName: field(formData, "fullName"),
    email: field(formData, "email"),
    phone: field(formData, "phone"),
  };
  const result = await updateProfile(viewer.accountId, {
    ...input,
    currentPassword: field(formData, "currentPassword"),
  });
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values: input };

  revalidatePath("/", "layout");
  return {
    notice: result.emailChanged
      ? "Saved. Use your new email address the next time you sign in."
      : "Your details are saved.",
  };
}

export async function saveAddressAction(_: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireCustomer();
  const input = {
    street: field(formData, "street"),
    city: field(formData, "city"),
    phone: field(formData, "phone"),
    notes: field(formData, "notes"),
  };
  const addressId = whole(field(formData, "addressId"));
  const result = await saveAddress(viewer.accountId, addressId, {
    ...input,
    makeDefault: field(formData, "makeDefault") === "on",
  });
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values: input };

  revalidatePath("/account/addresses");
  redirect(`/account/addresses?saved=${addressId ? "edited" : "added"}`);
}

/** Delete and "make default" buttons on the address list. */
export async function addressListAction(formData: FormData) {
  const viewer = await requireCustomer();
  const addressId = whole(field(formData, "addressId"));
  if (addressId === null) redirect("/account/addresses");

  const intent = field(formData, "intent");
  const result =
    intent === "delete"
      ? await deleteAddress(viewer.accountId, addressId)
      : await setDefaultAddress(viewer.accountId, addressId);

  revalidatePath("/account/addresses");
  if (!result.ok) redirect(`/account/addresses?error=${encodeURIComponent(result.error ?? "Something went wrong.")}`);
  redirect(`/account/addresses?saved=${intent === "delete" ? "deleted" : "default"}`);
}
