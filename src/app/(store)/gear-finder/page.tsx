import { ArrowRight, Compass, RotateCcw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { cx } from "@/lib/cx";
import { formatPrice } from "@/lib/money";
import { getViewer } from "@/server/auth/current";
import { isStaff } from "@/server/auth/policy";
import { experienceLevels } from "@/server/db/schema";
import type { ProductDetails } from "@/server/modules/catalog/product";
import {
  answersHref,
  levelLabels,
  type QuestionnaireState,
  readAnswers,
} from "@/server/modules/gear-finder/questionnaire";
import { type QuestionnaireOptions, questionnaireOptions, recommend } from "@/server/modules/gear-finder/recommend";
import { AddToCart } from "../shop/[id]/add-to-cart";

export const metadata: Metadata = { title: "Sports Gear Finder" };

type ViewerKind = "customer" | "guest" | "staff";

/**
 * The Sports Gear Finder (FR-CUS-37 to FR-CUS-41). Open to guests (Phase III Table 2).
 * The answers are sent with GET, so results can be shared, refreshed and reopened for editing.
 */
export default async function GearFinderPage({ searchParams }: PageProps<"/gear-finder">) {
  const [params, viewer, options] = await Promise.all([searchParams, getViewer(), questionnaireOptions()]);
  const state = readAnswers(
    params,
    options.sports.map((s) => s.id),
  );
  const results = state.answers ? await recommend(state.answers) : null;
  const viewerKind: ViewerKind = !viewer ? "guest" : isStaff(viewer.roleCode) ? "staff" : "customer";

  return (
    <div className="space-y-10">
      <header className="animate-rise max-w-2xl">
        <p className="eyebrow flex items-center gap-2 text-mute">
          <Compass className="size-4" aria-hidden="true" /> Sports Gear Finder
        </p>
        <h1 className="display mt-3 text-5xl sm:text-6xl">Find your gear.</h1>
        <p className="mt-3 text-mute">
          Tell us your sport, your level, what you want to spend and what matters most. We will suggest gear that fits.
        </p>
      </header>

      {results ? (
        <Results state={state} options={options} results={results} viewer={viewerKind} />
      ) : (
        <Questionnaire state={state} options={options} />
      )}
    </div>
  );
}

function Questionnaire({ state, options }: { state: QuestionnaireState; options: QuestionnaireOptions }) {
  const { values, errors } = state;

  if (options.sports.length === 0) {
    return <Notice>The Gear Finder is not available right now. Please browse the shop instead.</Notice>;
  }

  return (
    <form
      action="/gear-finder"
      aria-label="Gear Finder questionnaire"
      className="max-w-2xl space-y-6 rounded-3xl border border-line bg-chalk p-6 sm:p-8"
      noValidate
    >
      {Object.keys(errors).length > 0 && (
        <Notice tone="error">Some answers need fixing before we can suggest gear.</Notice>
      )}

      <Question id="sport" label="1. Which sport?" error={errors.sport}>
        <select
          id="sport"
          name="sport"
          defaultValue={values.sport}
          aria-invalid={errors.sport ? true : undefined}
          aria-describedby={errors.sport ? "sport-error" : undefined}
          className={inputClass}
        >
          <option value="">Choose a sport</option>
          {options.sports.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </Question>

      <fieldset aria-describedby={errors.level ? "level-error" : undefined}>
        <legend className="text-sm font-semibold">2. Your experience level?</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {experienceLevels.map((level) => (
            <label
              key={level}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm font-medium has-[:checked]:border-ink has-[:checked]:ring-2 has-[:checked]:ring-ink"
            >
              <input type="radio" name="level" value={level} defaultChecked={values.level === level} />
              {levelLabels[level]}
            </label>
          ))}
        </div>
        {errors.level && (
          <p id="level-error" className="mt-2 text-xs font-medium text-danger">
            {errors.level}
          </p>
        )}
      </fieldset>

      <Question
        id="budget"
        label="3. Your budget per item?"
        hint="The most you want to pay for one product, in US dollars."
        error={errors.budget}
      >
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-mute" aria-hidden="true">
            $
          </span>
          <input
            id="budget"
            name="budget"
            inputMode="decimal"
            defaultValue={values.budget}
            placeholder="100"
            aria-invalid={errors.budget ? true : undefined}
            aria-describedby={errors.budget ? "budget-error" : "budget-hint"}
            className={cx(inputClass, "pl-8")}
          />
        </div>
      </Question>

      <Question id="preference" label="4. What matters most to you?">
        <select id="preference" name="preference" defaultValue={values.preference} className={inputClass}>
          <option value="">No preference</option>
          {options.preferences.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </Question>

      <Button variant="ink" className="w-full sm:w-auto">
        Show my gear <ArrowRight className="size-4" aria-hidden="true" />
      </Button>
    </form>
  );
}

function Question({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-mute">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function Results({
  state,
  options,
  results,
  viewer,
}: {
  state: QuestionnaireState;
  options: QuestionnaireOptions;
  results: ProductDetails[];
  viewer: ViewerKind;
}) {
  const answers = state.answers!;
  const sportName = options.sports.find((s) => s.id === answers.sportId)?.name ?? "Your sport";
  const summary = [
    sportName,
    levelLabels[answers.level],
    `Up to ${formatPrice(answers.budget)}`,
    answers.preference ?? "No preference",
  ];
  const editHref = answersHref(state.values, true);
  const resultsHref = answersHref(state.values);

  return (
    <section aria-labelledby="results-title" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="results-title" className="text-2xl font-bold">
            {results.length === 0
              ? "No matches yet"
              : `${results.length} ${results.length === 1 ? "recommendation" : "recommendations"}`}
          </h2>
          <ul aria-label="Your answers" className="mt-2 flex flex-wrap gap-2">
            {summary.map((item, i) => (
              <li key={i} className="rounded-full bg-ink/5 px-3 py-1 text-sm">
                {item}
              </li>
            ))}
          </ul>
        </div>
        <ButtonLink href={editHref} variant="outline">
          <RotateCcw className="size-4" aria-hidden="true" /> Change your answers
        </ButtonLink>
      </div>

      {results.length === 0 ? (
        // FR-CUS-40: say nothing matched and invite the customer to change the answers.
        <Notice>
          No products match your answers. Try a higher budget, another level or a different preference.{" "}
          <Link href={editHref} className="font-semibold underline">
            Change your answers
          </Link>
        </Notice>
      ) : (
        <ul className="grid gap-6 lg:grid-cols-2">
          {results.map((item) => (
            <li key={item.productId} className="overflow-hidden rounded-3xl border border-line bg-chalk">
              <article aria-labelledby={`result-${item.productId}`}>
                <Link href={`/shop/${item.productId}`} className="group flex gap-4 p-4 sm:p-5">
                  <div className="relative aspect-square w-28 shrink-0 overflow-hidden rounded-2xl bg-ink sm:w-36">
                    {item.imageUrl ? (
                      // Product images come from managers as plain URLs, as in the shop.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="size-full object-cover transition duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex size-full items-end p-3" aria-hidden="true">
                        <span className="display text-2xl text-ink-3">{item.sport}</span>
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="eyebrow text-mute">{[item.brand, item.category].filter(Boolean).join(" · ")}</p>
                    <h3 id={`result-${item.productId}`} className="font-semibold leading-snug group-hover:underline">
                      {item.name}
                    </h3>
                    <p className="font-mono tabular-nums">{formatPrice(item.price)}</p>
                    <p className="flex items-center gap-1 text-sm font-semibold">
                      View details <ArrowRight className="size-3.5" aria-hidden="true" />
                    </p>
                  </div>
                </Link>
                <div className="border-t border-line p-4 sm:p-5">
                  <AddToCart
                    productId={item.productId}
                    variants={item.variants}
                    colors={item.colors}
                    sizes={item.sizes}
                    lowStock={Math.max(3, Math.min(item.lowStockThreshold, 5))}
                    viewer={viewer}
                    signInNext={resultsHref}
                  />
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
