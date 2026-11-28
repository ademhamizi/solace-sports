"use server";

import { redirect } from "next/navigation";
import { requestMeta, setSessionCookie } from "@/server/auth/current";
import { isStaff } from "@/server/auth/policy";
import { requestPasswordReset, resetPassword } from "@/server/auth/recovery";
import { signIn } from "@/server/auth/sign-in";
import { registerCustomer } from "@/server/modules/accounts/register";
import { field, type FormState } from "@/lib/form-state";

/** Only same-site paths, so `?next=` cannot send people to another website. */
function safeNext(value: string) {
  return value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : null;
}

export async function loginAction(_: FormState, formData: FormData): Promise<FormState> {
  const email = field(formData, "email");
  const password = field(formData, "password");
  const values = { email };

  if (!email || !password) return { error: "Enter your email address and password.", values };

  const result = await signIn(email, password, await requestMeta());
  if (!result.ok) {
    return result.reason === "locked"
      ? { lockedUntil: result.until.toISOString(), values }
      : { error: "Invalid email or password.", values };
  }

  await setSessionCookie(result.token);
  redirect(safeNext(field(formData, "next")) ?? (isStaff(result.roleCode) ? "/office" : "/"));
}

export async function registerAction(_: FormState, formData: FormData): Promise<FormState> {
  const input = {
    fullName: field(formData, "fullName"),
    email: field(formData, "email"),
    password: field(formData, "password"),
  };

  const result = await registerCustomer(input, await requestMeta());
  if (!result.ok) {
    return {
      error: result.error,
      fieldErrors: result.fieldErrors,
      values: { fullName: input.fullName, email: input.email },
    };
  }

  await setSessionCookie(result.token);
  redirect("/account?welcome=1");
}

export async function forgotPasswordAction(_: FormState, formData: FormData): Promise<FormState> {
  const email = field(formData, "email");
  if (!email.includes("@")) {
    return { fieldErrors: { email: "Enter the email address you signed up with." }, values: { email } };
  }

  await requestPasswordReset(email, await requestMeta());
  return { done: true, values: { email } };
}

export async function resetPasswordAction(token: string, _: FormState, formData: FormData): Promise<FormState> {
  const result = await resetPassword(token, field(formData, "password"), await requestMeta());
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors };
  redirect("/login?reason=reset");
}
