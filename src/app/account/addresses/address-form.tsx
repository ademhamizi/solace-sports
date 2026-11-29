"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";
import { saveAddressAction } from "../actions";

type Address = {
  addressId: number;
  street: string;
  city: string;
  phone: string | null;
  notes: string | null;
  isDefault: boolean;
};

/** Add a new address, or edit an existing one (FR-CUS-08). */
export function AddressForm({ editing, first }: { editing: Address | null; first: boolean }) {
  const [state, action] = useActionState(saveAddressAction, {} as FormState);
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {};

  return (
    <form action={action} className="grid gap-5 sm:grid-cols-2" noValidate>
      {editing && <input type="hidden" name="addressId" value={editing.addressId} />}
      {state.error && (
        <Notice tone="error" className="sm:col-span-2">
          {state.error}
        </Notice>
      )}

      <Field
        name="street"
        label="Street and building"
        autoComplete="street-address"
        defaultValue={values.street ?? editing?.street}
        error={errors.street}
        className="sm:col-span-2"
        required
      />
      <Field
        name="city"
        label="City"
        autoComplete="address-level2"
        defaultValue={values.city ?? editing?.city}
        error={errors.city}
        required
      />
      <Field
        name="phone"
        label="Phone number"
        type="tel"
        autoComplete="tel"
        placeholder="+961 70 123 456"
        defaultValue={values.phone ?? editing?.phone ?? ""}
        error={errors.phone}
        required
      />
      <Field
        name="notes"
        label="Notes for the driver (optional)"
        defaultValue={values.notes ?? editing?.notes ?? ""}
        maxLength={300}
        error={errors.notes}
        className="sm:col-span-2"
      />
      {!first && !editing?.isDefault && (
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="makeDefault" className="size-4 accent-ink" />
          Use this as my default address at checkout
        </label>
      )}

      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <SubmitButton variant="ink" pendingLabel="Saving…">
          {editing ? "Save changes" : "Add address"}
        </SubmitButton>
        {editing && (
          <Link href="/account/addresses" className="px-3 text-sm font-medium text-mute hover:text-ink">
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}
