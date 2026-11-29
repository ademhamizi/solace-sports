"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";
import { cancelOrderAction } from "../actions";

/** FR-CUS-51: the customer is asked to confirm before a Pending order is cancelled. */
export function CancelOrder({ orderNumber, seenAt, refund }: { orderNumber: string; seenAt: string; refund: boolean }) {
  const [state, action] = useActionState(cancelOrderAction, {} as FormState);
  const [asking, setAsking] = useState(false);

  return (
    <div className="space-y-3">
      {state.error && <Notice tone="error">{state.error}</Notice>}
      {!asking ? (
        <Button type="button" variant="outline" onClick={() => setAsking(true)}>
          Cancel order
        </Button>
      ) : (
        <form
          action={action}
          className="space-y-4 rounded-2xl border border-danger/30 bg-danger-soft p-5"
          role="alertdialog"
          aria-labelledby="cancel-title"
        >
          <input type="hidden" name="orderNumber" value={orderNumber} />
          <input type="hidden" name="seenAt" value={seenAt} />
          <div>
            <p id="cancel-title" className="font-semibold text-danger">
              Cancel order {orderNumber}?
            </p>
            <p className="mt-1 text-sm text-ink">
              {refund ? "Your payment will be refunded. " : ""}This cannot be undone.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <SubmitButton variant="danger" pendingLabel="Cancelling…">
              Yes, cancel it
            </SubmitButton>
            <Button type="button" variant="ghost" onClick={() => setAsking(false)}>
              No, keep my order
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
