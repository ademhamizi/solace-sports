"use client";

import { KeyRound } from "lucide-react";
import { useActionState, useState } from "react";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordMeter } from "@/components/ui/password-meter";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";
import { createEmployeeAction, setGrantsAction, updateEmployeeAction } from "./actions";

export type Grantable = { code: string; description: string };

/** The Grant permissions of Table 2 as tick boxes. Nothing else is ever offered (FR-MGR-14). */
function GrantChoices({ options, checked, disabled }: { options: Grantable[]; checked: string[]; disabled?: boolean }) {
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="mb-2 text-sm font-semibold">Extra permissions</legend>
      {options.map((option) => (
        <label
          key={option.code}
          className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm has-[:checked]:border-ink has-[:checked]:bg-lime-soft"
        >
          <input
            type="checkbox"
            name="grants"
            value={option.code}
            defaultChecked={checked.includes(option.code)}
            className="size-4 accent-ink"
          />
          <span className="flex-1">{option.description}</span>
          <span className="font-mono text-[0.7rem] text-fog">{option.code}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Manager Workflow 3, create (FR-MGR-11). Staff passwords need at least 15 characters (FR-SYS-03). */
export function CreateEmployeeForm({ grantable, minLength }: { grantable: Grantable[]; minLength: number }) {
  const [state, action] = useActionState(createEmployeeAction, {} as FormState);
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {};
  const [length, setLength] = useState(0);

  return (
    <form action={action} className="space-y-6" noValidate>
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          name="fullName"
          label="Full name"
          autoComplete="off"
          defaultValue={values.fullName}
          error={errors.fullName}
          placeholder="Hala Nassif"
        />
        <Field
          name="email"
          label="Work email"
          type="email"
          autoComplete="off"
          defaultValue={values.email}
          error={errors.email}
          placeholder="hala.nassif@solacesports.com"
        />
      </div>
      <Field
        name="password"
        label="First password"
        error={errors.password}
        hint={<PasswordMeter length={length} min={minLength} />}
      >
        {(control) => (
          <PasswordInput
            name="password"
            autoComplete="new-password"
            onChange={(e) => setLength([...e.target.value].length)}
            {...control}
          />
        )}
      </Field>
      <p className="-mt-3 text-xs text-mute">
        Give it to the employee in person. They can change it under Security after signing in.
      </p>
      <GrantChoices options={grantable} checked={values.grants?.split(",") ?? []} />
      <SubmitButton variant="ink" pendingLabel="Creating…">
        Create account
      </SubmitButton>
    </form>
  );
}

/** Manager Workflow 3, edit: name and email (FR-MGR-12). */
export function EmployeeDetailsForm({
  accountId,
  fullName,
  email,
}: {
  accountId: number;
  fullName: string;
  email: string;
}) {
  const [state, action] = useActionState(updateEmployeeAction, {} as FormState);
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {};

  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="accountId" value={accountId} />
      {state.notice && <Notice tone="success">{state.notice}</Notice>}
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="fullName" label="Full name" defaultValue={values.fullName ?? fullName} error={errors.fullName} />
        <Field
          name="email"
          label="Work email"
          type="email"
          defaultValue={values.email ?? email}
          error={errors.email}
          hint="The employee signs in with this address."
        />
      </div>
      <SubmitButton variant="ink" pendingLabel="Saving…">
        Save details
      </SubmitButton>
    </form>
  );
}

/** Grant or withdraw permissions in one save; each change is logged (FR-MGR-14, FR-MGR-15). */
export function GrantsForm({
  accountId,
  grantable,
  current,
  active,
}: {
  accountId: number;
  grantable: Grantable[];
  current: string[];
  active: boolean;
}) {
  const [state, action] = useActionState(setGrantsAction, {} as FormState);

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="accountId" value={accountId} />
      {state.notice && <Notice tone="success">{state.notice}</Notice>}
      {state.error && <Notice tone="error">{state.error}</Notice>}
      {!active && (
        <Notice tone="info">
          This account is disabled, so no permission can be granted. You can still withdraw the ones it has.
        </Notice>
      )}
      <GrantChoices options={grantable} checked={current} />
      <SubmitButton variant="ink" pendingLabel="Saving…">
        <KeyRound className="size-4" aria-hidden="true" /> Save permissions
      </SubmitButton>
    </form>
  );
}
