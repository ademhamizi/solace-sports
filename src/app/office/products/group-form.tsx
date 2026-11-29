"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";
import type { GroupKind } from "@/server/modules/catalog/manage";
import { saveGroupAction } from "./actions";

type Props = {
  kind: GroupKind;
  label: string;
  editing: { id: number; name: string } | null;
  cancelHref: string;
};

/** Create a category or sport, or rename one (FR-MGR-24, FR-MGR-25). */
export function GroupForm({ kind, label, editing, cancelHref }: Props) {
  const [state, action] = useActionState(saveGroupAction, {} as FormState);

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="kind" value={kind} />
      {editing && <input type="hidden" name="id" value={editing.id} />}
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <Field
        name="name"
        label={`${label} name`}
        defaultValue={state.values?.name ?? editing?.name ?? ""}
        error={state.fieldErrors?.name}
        placeholder={kind === "category" ? "Bags" : "Tennis"}
        className="max-w-md"
      />
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton variant="ink" pendingLabel="Saving…">
          {editing ? "Save name" : `Add ${label.toLowerCase()}`}
        </SubmitButton>
        {editing && (
          <Link
            href={cancelHref}
            className="rounded-full px-4 py-2 text-sm font-medium text-mute hover:bg-paper hover:text-ink"
          >
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}
