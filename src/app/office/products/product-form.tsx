"use client";

import { useActionState } from "react";
import { Field, inputClass } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import { cx } from "@/lib/cx";
import type { FormState } from "@/lib/form-state";
import { saveProductAction } from "./actions";

type Option = { id: number; name: string };

export type ProductFormValues = {
  productId: number;
  name: string;
  brand: string | null;
  gender: string | null;
  categoryId: number;
  sportId: number;
  price: string;
  description: string | null;
  imageUrl: string | null;
  isActive: boolean;
};

const genders = [
  ["", "Not set"],
  ["MEN", "Men"],
  ["WOMEN", "Women"],
  ["UNISEX", "Unisex"],
  ["KIDS", "Kids"],
] as const;

type Props = {
  product?: ProductFormValues;
  categories: Option[];
  sports: Option[];
};

/**
 * Add a product (FR-MGR-02) or edit its details (FR-MGR-03). The required fields are name,
 * category, sport and price. On a new product the threshold may stay empty and becomes 5.
 */
export function ProductForm({ product, categories, sports }: Props) {
  const [state, action] = useActionState(saveProductAction, {} as FormState);
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {};
  const editing = Boolean(product);

  // After a refused save, show what the manager typed; otherwise the stored value.
  const value = (name: string, fallback: string | number | null | undefined) => values[name] ?? String(fallback ?? "");

  return (
    <form action={action} className="space-y-6" noValidate>
      {product && <input type="hidden" name="productId" value={product.productId} />}
      {state.error && <Notice tone="error">{state.error}</Notice>}

      <div className="grid gap-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Field
          name="name"
          label="Product name"
          defaultValue={value("name", product?.name)}
          error={errors.name}
          placeholder="Basketball Pro Ball"
          required
        />
        <Field
          name="brand"
          label="Brand (optional)"
          defaultValue={value("brand", product?.brand)}
          error={errors.brand}
          placeholder="Wilson"
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <Field name="categoryId" label="Category" error={errors.categoryId}>
          {(control) => (
            <select
              name="categoryId"
              defaultValue={value("categoryId", product?.categoryId)}
              className={inputClass}
              {...control}
            >
              <option value="">Choose a category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field name="sportId" label="Sport" error={errors.sportId}>
          {(control) => (
            <select
              name="sportId"
              defaultValue={value("sportId", product?.sportId)}
              className={inputClass}
              {...control}
            >
              <option value="">Choose a sport</option>
              {sports.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field name="gender" label="Gender" error={errors.gender}>
          {(control) => (
            <select name="gender" defaultValue={value("gender", product?.gender)} className={inputClass} {...control}>
              {genders.map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <div className={cx("grid gap-5", editing ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
        <Field
          name="price"
          label="Price (USD)"
          inputMode="decimal"
          defaultValue={value("price", product ? Number(product.price).toString() : "")}
          error={errors.price}
          placeholder="35.00"
          required
        />
        {!editing && (
          <Field
            name="lowStockThreshold"
            label="Low-stock threshold"
            inputMode="numeric"
            defaultValue={values.lowStockThreshold ?? ""}
            error={errors.lowStockThreshold}
            placeholder="5"
            hint="Leave empty for the default of 5 units."
          />
        )}
        <Field
          name="imageUrl"
          label="Image (optional)"
          defaultValue={value("imageUrl", product?.imageUrl)}
          error={errors.imageUrl}
          placeholder="/products/basketball.jpg"
        />
      </div>

      <Field name="description" label="Description (optional)" error={errors.description}>
        {(control) => (
          <textarea
            name="description"
            rows={4}
            defaultValue={value("description", product?.description)}
            className={cx(inputClass, "h-auto py-3")}
            {...control}
          />
        )}
      </Field>

      <label className="flex items-start gap-3 rounded-xl border border-line bg-paper/60 px-4 py-3 text-sm">
        <input
          type="checkbox"
          name="isActive"
          defaultChecked={values.isActive !== undefined ? values.isActive === "on" : (product?.isActive ?? true)}
          className="mt-0.5 size-4 accent-ink"
        />
        <span>
          <span className="font-semibold">Active: show it in the store</span>
          <span className="block text-mute">Untick to hide it from customers. Old orders keep showing it.</span>
        </span>
      </label>

      <SubmitButton variant="ink" pendingLabel="Saving…">
        {editing ? "Save changes" : "Add product"}
      </SubmitButton>
    </form>
  );
}
