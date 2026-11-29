"use client";

import { useActionState, useState } from "react";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { PasswordInput } from "@/components/ui/password-input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";
import { updateProfileAction } from "./actions";

type Profile = { fullName: string; email: string; phone: string | null };

/** View and edit name, email and phone (FR-CUS-06). */
export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, action] = useActionState(updateProfileAction, {} as FormState);
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {};
  const [email, setEmail] = useState(values.email ?? profile.email);
  const emailChanged = email.trim().toLowerCase() !== profile.email;

  return (
    <form action={action} className="mt-6 space-y-5" noValidate>
      {state.notice && <Notice tone="success">{state.notice}</Notice>}
      {state.error && <Notice tone="error">{state.error}</Notice>}

      <Field
        name="fullName"
        label="Full name"
        autoComplete="name"
        defaultValue={values.fullName ?? profile.fullName}
        error={errors.fullName}
        required
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          name="email"
          label="Email address"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          required
        />
        <Field
          name="phone"
          label="Phone number (optional)"
          type="tel"
          autoComplete="tel"
          placeholder="+961 70 123 456"
          defaultValue={values.phone ?? profile.phone ?? ""}
          error={errors.phone}
        />
      </div>

      {emailChanged && (
        <Field
          name="currentPassword"
          label="Current password"
          error={errors.currentPassword}
          hint="You sign in with your email, so we ask for your password before changing it."
        >
          {(control) => <PasswordInput name="currentPassword" autoComplete="current-password" {...control} />}
        </Field>
      )}

      <SubmitButton variant="ink" pendingLabel="Saving…">
        Save details
      </SubmitButton>
    </form>
  );
}
