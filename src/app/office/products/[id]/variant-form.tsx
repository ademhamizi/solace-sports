"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/form-state";
import { saveVariantAction } from "../actions";

type Variant = {
  variantId: number;
  sku: string;
  size: string;
  color: string;
  stockQuantity: number;
  isActive: boolean;
};

/**
 * Add a size and colour, or edit one: size, colour, SKU, quantity and active status (FR-MGR-05).
 * The server refuses an SKU that exists anywhere, or a size and colour this product already has (FR-MGR-06).
 */
export function VariantForm({ productId, editing }: { productId: number; editing: Variant | null }) {
  const [state, action] = useActionState(saveVariantAction, {} as FormState);
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {};
  const value = (name: keyof Variant, fallback: string | number | undefined) => values[name] ?? String(fallback ?? "");

  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="productId" value={productId} />
      {editing && <input type="hidden" name="variantId" value={editing.variantId} />}
      {state.error && <Notice tone="error">{state.error}</Notice>}

      <div className="grid gap-4 sm:grid-cols-4">
        <Field
          name="size"
          label="Size"
          defaultValue={value("size", editing?.size)}
          error={errors.size}
          placeholder="42 or One size"
        />
        <Field
          name="color"
          label="Colour"
          defaultValue={value("color", editing?.color)}
          error={errors.color}
          placeholder="Black"
        />
        <Field
          name="sku"
          label="SKU"
          defaultValue={value("sku", editing?.sku)}
          error={errors.sku}
          placeholder="RS-X1-45-BLK"
          className="sm:col-span-1"
        />
        <Field
          name="stockQuantity"
          label="Quantity"
          inputMode="numeric"
          defaultValue={value("stockQuantity", editing?.stockQuantity ?? 0)}
          error={errors.stockQuantity}
        />
      </div>

      {editing && (
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="isActive" defaultChecked={editing.isActive} className="size-4 accent-ink" />
          <span>
            <span className="font-semibold">Active</span>
            <span className="text-mute">: customers can choose this size and colour</span>
          </span>
        </label>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton variant="ink" pendingLabel="Saving…">
          {editing ? "Save size" : "Add size"}
        </SubmitButton>
        {editing && (
          <Link
            href={`/office/products/${productId}#sizes`}
            className="rounded-full px-4 py-2 text-sm font-medium text-mute hover:bg-paper hover:text-ink"
          >
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}
