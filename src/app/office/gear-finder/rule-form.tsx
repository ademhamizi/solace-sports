"use client";

import { useActionState, useState } from "react";
import { Field, inputClass } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import { cx } from "@/lib/cx";
import type { FormState } from "@/lib/form-state";
import { formatPrice } from "@/lib/money";
import type { ManagedRule, RuleFormOptions } from "@/server/modules/gear-finder/rules";
import { saveRuleAction } from "./actions";

const levels = [
  ["BEGINNER", "Beginner"],
  ["INTERMEDIATE", "Intermediate"],
  ["ADVANCED", "Advanced"],
] as const;

type Props = { rule?: ManagedRule; options: RuleFormOptions };

const ids = (text: string | undefined) => (text ? text.split(",").filter(Boolean).map(Number) : undefined);
const amount = (value: string | undefined) => (value === undefined ? "" : Number(value).toString());

/**
 * Add a recommendation rule or edit one (FR-MGR-28): sport, level, budget range, an optional
 * preference, and the products and/or categories it recommends. The product list follows the
 * chosen sport, because a rule only recommends its own sport's gear.
 */
export function RuleForm({ rule, options }: Props) {
  const [state, action] = useActionState(saveRuleAction, {} as FormState);
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {};
  const editing = Boolean(rule);

  const value = (name: string, fallback: string | number | null | undefined) => values[name] ?? String(fallback ?? "");

  const [sportId, setSportId] = useState(Number(value("sportId", rule?.sportId)) || 0);
  const [products, setProducts] = useState(() => new Set(ids(values.productIds) ?? rule?.productIds ?? []));
  const [categories, setCategories] = useState(() => new Set(ids(values.categoryIds) ?? rule?.categoryIds ?? []));

  const toggle = (set: Set<number>, update: (next: Set<number>) => void, id: number) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    update(next);
  };

  // Active choices, plus anything this rule already links to, so nothing is dropped unseen.
  const sports = options.sports.filter((s) => s.isActive || s.id === rule?.sportId);
  // Ticked products of another sport stay visible, marked, so the manager can untick them.
  const sportProducts = options.products.filter((p) => (p.sportId === sportId && p.isActive) || products.has(p.id));
  const shownCategories = options.categories.filter((c) => c.isActive || categories.has(c.id));
  const linkError = errors.links;

  return (
    <form action={action} className="space-y-6" noValidate>
      {rule && <input type="hidden" name="ruleId" value={rule.ruleId} />}
      {state.error && <Notice tone="error">{state.error}</Notice>}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="sportId" label="Sport" error={errors.sportId}>
          {(control) => (
            <select
              name="sportId"
              value={sportId || ""}
              onChange={(event) => setSportId(Number(event.target.value))}
              className={inputClass}
              {...control}
            >
              <option value="">Choose a sport</option>
              {sports.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {!s.isActive && " (inactive)"}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field name="experienceLevel" label="Experience level" error={errors.experienceLevel}>
          {(control) => (
            <select
              name="experienceLevel"
              defaultValue={value("experienceLevel", rule?.experienceLevel)}
              className={inputClass}
              {...control}
            >
              <option value="">Choose a level</option>
              {levels.map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <Field
          name="budgetMin"
          label="Minimum budget (USD)"
          inputMode="decimal"
          defaultValue={values.budgetMin ?? amount(rule?.budgetMin)}
          error={errors.budgetMin}
          placeholder="0"
          required
        />
        <Field
          name="budgetMax"
          label="Maximum budget (USD)"
          inputMode="decimal"
          defaultValue={values.budgetMax ?? amount(rule?.budgetMax)}
          error={errors.budgetMax}
          placeholder="200"
          required
        />
        <Field
          name="preference"
          label="Preference (optional)"
          list="rule-preferences"
          maxLength={40}
          defaultValue={value("preference", rule?.preference)}
          error={errors.preference}
          placeholder="Cushioning"
          hint="Leave empty to match any preference."
        />
        <datalist id="rule-preferences">
          {options.preferences.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </div>
      <p className="-mt-3 text-xs text-mute">
        The rule applies when the customer&apos;s budget falls between the minimum and maximum, both included.
      </p>

      <fieldset className="space-y-3" aria-describedby={linkError ? "links-error" : undefined}>
        <legend className="text-sm font-semibold">Recommends</legend>
        <p className="text-xs text-mute">
          Tick products, categories or both. A category recommends its products in the rule&apos;s sport. Customers only
          see active products priced within their budget.
        </p>
        {linkError && (
          <p id="links-error" className="text-xs font-medium text-danger">
            {linkError}
          </p>
        )}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="rounded-2xl border border-line bg-paper/40">
            <p className="flex items-baseline justify-between border-b border-line px-4 py-2.5 text-sm font-semibold">
              Products <span className="text-xs font-normal text-mute">{products.size} chosen</span>
            </p>
            {errors.productIds && <p className="px-4 pt-2 text-xs font-medium text-danger">{errors.productIds}</p>}
            {!sportId ? (
              <p className="px-4 py-6 text-sm text-mute">Choose a sport to see its products.</p>
            ) : sportProducts.length === 0 ? (
              <p className="px-4 py-6 text-sm text-mute">This sport has no active products yet.</p>
            ) : (
              <ul className="max-h-72 divide-y divide-line overflow-y-auto">
                {sportProducts.map((p) => (
                  <li key={p.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-4 py-2 text-sm hover:bg-chalk">
                      <input
                        type="checkbox"
                        name="productIds"
                        value={p.id}
                        checked={products.has(p.id)}
                        onChange={() => toggle(products, setProducts, p.id)}
                        className="size-4 accent-ink"
                      />
                      <span className={cx("min-w-0 flex-1", !p.isActive && "text-mute")}>
                        <span className="block truncate font-medium">{p.name}</span>
                        <span className="block text-xs text-mute">
                          {p.category}
                          {!p.isActive && " · inactive"}
                          {p.sportId !== sportId && " · another sport, untick it"}
                        </span>
                      </span>
                      <span className="font-mono text-xs">{formatPrice(p.price)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-line bg-paper/40">
            <p className="flex items-baseline justify-between border-b border-line px-4 py-2.5 text-sm font-semibold">
              Categories <span className="text-xs font-normal text-mute">{categories.size} chosen</span>
            </p>
            {errors.categoryIds && <p className="px-4 pt-2 text-xs font-medium text-danger">{errors.categoryIds}</p>}
            {shownCategories.length === 0 ? (
              <p className="px-4 py-6 text-sm text-mute">No active categories.</p>
            ) : (
              <ul className="max-h-72 divide-y divide-line overflow-y-auto">
                {shownCategories.map((c) => (
                  <li key={c.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-4 py-2 text-sm hover:bg-chalk">
                      <input
                        type="checkbox"
                        name="categoryIds"
                        value={c.id}
                        checked={categories.has(c.id)}
                        onChange={() => toggle(categories, setCategories, c.id)}
                        className="size-4 accent-ink"
                      />
                      <span className={cx("flex-1 font-medium", !c.isActive && "text-mute")}>
                        {c.name}
                        {!c.isActive && " (inactive)"}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </fieldset>

      {!editing && (
        <label className="flex items-start gap-3 rounded-xl border border-line bg-paper/60 px-4 py-3 text-sm">
          <input
            type="checkbox"
            name="isActive"
            defaultChecked={values.isActive !== undefined ? values.isActive === "on" : true}
            className="mt-0.5 size-4 accent-ink"
          />
          <span>
            <span className="font-semibold">Active: use it in the Gear Finder now</span>
            <span className="block text-mute">Untick to save it as inactive and switch it on later.</span>
          </span>
        </label>
      )}

      <SubmitButton variant="ink" pendingLabel="Saving…">
        {editing ? "Save changes" : "Add rule"}
      </SubmitButton>
    </form>
  );
}
