"use client";

import { useActionState, useState } from "react";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordMeter } from "@/components/ui/password-meter";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";
import { changePasswordAction, closeAccountAction } from "../actions";

export function ChangePasswordForm({ minLength }: { minLength: number }) {
  const [state, action] = useActionState(changePasswordAction, {} as FormState);
  const [length, setLength] = useState(0);
  const errors = state.fieldErrors ?? {};

  return (
    <form action={action} className="mt-6 space-y-5" noValidate>
      {state.notice && <Notice tone="success">{state.notice}</Notice>}
      {state.error && <Notice tone="error">{state.error}</Notice>}

      <Field name="currentPassword" label="Current password" error={errors.currentPassword}>
        {(control) => <PasswordInput name="currentPassword" autoComplete="current-password" required {...control} />}
      </Field>
      <Field
        name="newPassword"
        label="New password"
        error={errors.newPassword}
        hint={<PasswordMeter length={length} min={minLength} />}
      >
        {(control) => (
          <PasswordInput
            name="newPassword"
            autoComplete="new-password"
            minLength={minLength}
            required
            onChange={(e) => setLength([...e.target.value].length)}
            {...control}
          />
        )}
      </Field>
      <SubmitButton variant="ink" pendingLabel="Saving">
        Change password
      </SubmitButton>
    </form>
  );
}

export function CloseAccountForm() {
  const [state, action] = useActionState(closeAccountAction, {} as FormState);
  const errors = state.fieldErrors ?? {};

  return (
    <form action={action} className="mt-6 space-y-5" noValidate>
      {state.error && <Notice tone="error">{state.error}</Notice>}

      <Field name="password" label="Your password" error={errors.password}>
        {(control) => <PasswordInput name="password" autoComplete="current-password" required {...control} />}
      </Field>

      <div className="space-y-1">
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            name="confirm"
            className="mt-0.5 size-4 accent-danger"
            aria-invalid={!!errors.confirm}
          />
          I understand that closing my account is permanent.
        </label>
        {errors.confirm && <p className="text-xs font-medium text-danger">{errors.confirm}</p>}
      </div>

      <SubmitButton variant="danger" pendingLabel="Closing">
        Close my account
      </SubmitButton>
    </form>
  );
}
