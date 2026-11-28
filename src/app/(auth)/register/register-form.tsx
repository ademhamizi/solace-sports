"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordMeter } from "@/components/ui/password-meter";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";
import { registerAction } from "../actions";

export function RegisterForm({ minLength }: { minLength: number }) {
  const [state, action] = useActionState(registerAction, {} as FormState);
  const [length, setLength] = useState(0);
  const errors = state.fieldErrors ?? {};

  return (
    <form action={action} className="space-y-5 animate-rise" noValidate>
      {state.error && <Notice tone="error">{state.error}</Notice>}

      <Field
        name="fullName"
        label="Full name"
        autoComplete="name"
        defaultValue={state.values?.fullName}
        error={errors.fullName}
        required
      />
      <Field
        name="email"
        label="Email address"
        type="email"
        autoComplete="email"
        inputMode="email"
        defaultValue={state.values?.email}
        error={errors.email}
        required
      />
      <Field
        name="password"
        label="Password"
        error={errors.password}
        hint={<PasswordMeter length={length} min={minLength} />}
      >
        {(control) => (
          <PasswordInput
            name="password"
            autoComplete="new-password"
            minLength={minLength}
            required
            onChange={(e) => setLength([...e.target.value].length)}
            {...control}
          />
        )}
      </Field>

      <SubmitButton className="w-full" pendingLabel="Creating your account">
        Create account
      </SubmitButton>

      <p className="text-center text-sm text-mute">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-semibold text-ink underline decoration-lime decoration-2 underline-offset-4"
        >
          Sign in
        </Link>
      </p>
      <p className="text-center text-xs text-fog">Staff accounts are created by a store manager.</p>
    </form>
  );
}
