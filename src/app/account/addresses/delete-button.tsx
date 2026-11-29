"use client";

import { Trash2 } from "lucide-react";

/** Asks before deleting a saved address (TC-CUS-08-02: "click Delete and confirm"). */
export function DeleteAddressButton({ label }: { label: string }) {
  return (
    <button
      name="intent"
      value="delete"
      onClick={(event) => {
        if (!window.confirm(`Delete this address?\n\n${label}`)) event.preventDefault();
      }}
      className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-mute hover:bg-danger-soft hover:text-danger"
      aria-label={`Delete ${label}`}
    >
      <Trash2 className="size-4" aria-hidden="true" /> Delete
    </button>
  );
}
