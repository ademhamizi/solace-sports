"use client";

import { useActionState, useState } from "react";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordMeter } from "@/components/ui/password-meter";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";
import { resetPasswordAction } from "../../actions";

export function ResetForm({ token, email, minLength }: { token: string; email: string; minLength: number }) {
  const [state, action] = useActionState(resetPasswordAction.bind(null, token), {} as FormState);
  const [length, setLength] = useState(0);

  return (
    <form action={action} className="space-y-5 animate-rise" noValidate>
      {state.error && <Notice tone="error">{state.error}</Notice>}

      <input type="text" name="username" value={email} autoComplete="username" readOnly hidden />

      <Field
        name="password"
        label="New password"
        error={state.fieldErrors?.password}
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

      <SubmitButton className="w-full" pendingLabel="Saving">
        Save new password
      </SubmitButton>
    </form>
  );
}
