"use client";

import { useActionState } from "react";
import { Field, inputClass } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import { cx } from "@/lib/cx";
import type { FormState } from "@/lib/form-state";

type AdvanceProps = {
  action: (state: FormState, data: FormData) => Promise<FormState>;
  label: string;
};

export function AdvanceOrderForm({ action, label }: AdvanceProps) {
  const [state, submit] = useActionState(action, {});
  return (
    <form action={submit} className="space-y-3">
      {state.error && <Notice tone="error">{state.error}</Notice>}
      {state.notice && <Notice tone="success">{state.notice}</Notice>}
      <SubmitButton variant="ink" pendingLabel="Updating order">
        {label}
      </SubmitButton>
    </form>
  );
}

export function CancelOrderForm({ action }: Pick<AdvanceProps, "action">) {
  const [state, submit] = useActionState(action, {});
  return (
    <form action={submit} className="space-y-3">
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <Field name="reason" label="Cancellation reason" error={state.fieldErrors?.reason}>
        {(control) => (
          <textarea {...control} name="reason" rows={3} required className={cx(inputClass, "h-auto py-3")} />
        )}
      </Field>
      <SubmitButton variant="danger" pendingLabel="Cancelling order">
        Cancel order
      </SubmitButton>
    </form>
  );
}
