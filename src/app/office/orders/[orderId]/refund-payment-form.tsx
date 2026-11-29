"use client";

import { useActionState } from "react";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";

type Props = {
  paymentId: number;
  refunded: boolean;
  action: (state: FormState, data: FormData) => Promise<FormState>;
};

export function RefundPaymentForm({ paymentId, refunded, action }: Props) {
  const [state, submit] = useActionState(action, {});

  return (
    <>
      {state.notice && (
        <Notice tone="success" className="mt-3">
          {state.notice}
        </Notice>
      )}
      {state.error && (
        <Notice tone="error" className="mt-3">
          {state.error}
        </Notice>
      )}
      {!refunded && !state.notice && (
        <form action={submit} className="mt-3">
          <SubmitButton
            variant="outline"
            className="h-9 px-4"
            pendingLabel="Marking refunded"
            aria-label={`Mark refunded for payment ${paymentId}`}
          >
            Mark refunded
          </SubmitButton>
        </form>
      )}
    </>
  );
}
