"use client";

import { useActionState } from "react";
import { Field, inputClass } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";

type Props = {
  variantId: number;
  sku: string;
  action: (state: FormState, data: FormData) => Promise<FormState>;
};

export function AdjustStockForm({ variantId, sku, action }: Props) {
  const [state, submit] = useActionState(action, {});

  return (
    <details className="min-w-48">
      <summary
        className="cursor-pointer font-semibold underline underline-offset-4"
        aria-label={`Adjust stock for ${sku}`}
      >
        Adjust stock
      </summary>
      <form action={submit} className="mt-3 space-y-3">
        {state.error && <Notice tone="error">{state.error}</Notice>}
        {state.notice && <Notice tone="success">{state.notice}</Notice>}
        <Field name={`type-${variantId}`} label="Adjustment type" error={state.fieldErrors?.type}>
          {(control) => (
            <select {...control} name="type" className={inputClass} defaultValue="increase">
              <option value="increase">Increase</option>
              <option value="decrease">Decrease</option>
            </select>
          )}
        </Field>
        <Field name={`quantity-${variantId}`} label="Quantity" error={state.fieldErrors?.quantity}>
          {(control) => (
            <input {...control} name="quantity" type="number" min={1} step={1} required className={inputClass} />
          )}
        </Field>
        <SubmitButton variant="ink" pendingLabel="Saving">
          Apply adjustment
        </SubmitButton>
      </form>
    </details>
  );
}
