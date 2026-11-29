"use client";

import { useActionState } from "react";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";

type Props = {
  sku: string;
  alreadyOpen: boolean;
  action: (state: FormState, data: FormData) => Promise<FormState>;
};

export function SendAlertForm({ sku, alreadyOpen, action }: Props) {
  const [state, submit] = useActionState(action, {});

  return (
    <form action={submit} className="mt-2 space-y-2">
      {state.error && <Notice tone="error">{state.error}</Notice>}
      {state.notice && <Notice tone="success">{state.notice}</Notice>}
      {alreadyOpen ? (
        <p className="text-xs font-medium text-mute">Alert already open</p>
      ) : (
        <SubmitButton
          variant="outline"
          className="h-8 whitespace-nowrap px-3 text-xs"
          pendingLabel="Sending alert"
          aria-label={`Send alert for ${sku}`}
        >
          Send alert
        </SubmitButton>
      )}
    </form>
  );
}
