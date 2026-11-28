"use client";

import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";
import { forgotPasswordAction } from "../actions";

export function ForgotForm({ minutes }: { minutes: number }) {
  const [state, action] = useActionState(forgotPasswordAction, {} as FormState);

  if (state.done) {
    return (
      <div role="status" className="animate-rise rounded-2xl border border-line bg-chalk p-6">
        <MailCheck className="size-6 text-ok" aria-hidden="true" />
        <h2 className="mt-4 text-lg font-bold">Check your inbox</h2>
        <p className="mt-2 text-sm leading-relaxed text-mute">
          If an account exists for <span className="font-medium text-ink">{state.values?.email}</span>, a reset link is
          on its way. It works once and expires in {minutes} minutes.
        </p>
        <ButtonLink href="/login" variant="outline" className="mt-6 w-full">
          Back to sign in
        </ButtonLink>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-5 animate-rise" noValidate>
      <Field
        name="email"
        label="Email address"
        type="email"
        autoComplete="email"
        inputMode="email"
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
        required
      />
      <SubmitButton className="w-full" pendingLabel="Sending">
        Send reset link
      </SubmitButton>
      <p className="text-center text-sm text-mute">
        Remembered it?{" "}
        <Link
          href="/login"
          className="font-semibold text-ink underline decoration-lime decoration-2 underline-offset-4"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}
