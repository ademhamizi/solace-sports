"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";
import { setThresholdAction } from "../actions";

/**
 * One number for the whole product: every size and colour with this many or fewer
 * units is Low stock, and zero is Out of stock (FR-MGR-09, FR-MGR-10).
 */
export function ThresholdForm({ productId, threshold }: { productId: number; threshold: number }) {
  const [state, action] = useActionState(setThresholdAction, {} as FormState);
  const error = state.fieldErrors?.lowStockThreshold ?? state.error;

  return (
    <form action={action} className="space-y-3" noValidate>
      <input type="hidden" name="productId" value={productId} />
      {state.notice && <Notice tone="success">{state.notice}</Notice>}
      <Field
        name="lowStockThreshold"
        label="Low-stock threshold"
        inputMode="numeric"
        defaultValue={state.values?.lowStockThreshold ?? String(threshold)}
        error={error}
        hint="A whole number of 0 or more. The default is 5."
        className="max-w-xs"
      />
      <SubmitButton variant="outline" pendingLabel="Saving…">
        Save threshold
      </SubmitButton>
    </form>
  );
}
