import { experienceLevels } from "@/server/db/schema";

export type ExperienceLevel = (typeof experienceLevels)[number];

/**
 * The Sports Gear Finder questionnaire (FR-CUS-37): sport, experience level, budget and preference.
 * The answers travel in the page address, so this reads them back and checks each one.
 */

export const levelLabels: Record<ExperienceLevel, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
};

export const MAX_BUDGET = 1_000_000;

export type GearAnswers = {
  sportId: number;
  level: ExperienceLevel;
  /** The most the customer wants to pay for one product. */
  budget: number;
  /** Null means "No preference". */
  preference: string | null;
};

export type QuestionnaireValues = { sport: string; level: string; budget: string; preference: string };

export type QuestionnaireState = {
  /** True once the customer sent the form, so the page shows results or errors. */
  submitted: boolean;
  /** What to put back in the form fields. */
  values: QuestionnaireValues;
  errors: Partial<Record<keyof QuestionnaireValues, string>>;
  /** Present only when every answer is valid. */
  answers: GearAnswers | null;
};

type Params = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

const isLevel = (value: string): value is ExperienceLevel => (experienceLevels as readonly string[]).includes(value);

/**
 * Reads the answers from the address bar. `activeSportIds` are the sports a customer may pick,
 * the same ones Shop by Sport shows. `edit=1` reopens the filled-in form without checking it.
 */
export function readAnswers(params: Params, activeSportIds: number[]): QuestionnaireState {
  const values: QuestionnaireValues = {
    sport: first(params.sport),
    level: first(params.level).toUpperCase(),
    budget: first(params.budget),
    preference: first(params.preference).slice(0, 40),
  };

  const sent = ["sport", "level", "budget"].some((key) => params[key] !== undefined);
  if (!sent || first(params.edit) === "1") return { submitted: false, values, errors: {}, answers: null };

  const errors: QuestionnaireState["errors"] = {};

  const sportId = /^\d{1,9}$/.test(values.sport) ? Number(values.sport) : NaN;
  if (!activeSportIds.includes(sportId)) errors.sport = "Choose a sport.";

  if (!isLevel(values.level)) errors.level = "Choose your experience level.";

  const budget = /^\d{1,7}(\.\d{1,2})?$/.test(values.budget) ? Number(values.budget) : NaN;
  if (Number.isNaN(budget)) errors.budget = "Enter your budget as an amount, like 100 or 99.50.";
  else if (budget <= 0) errors.budget = "Enter a budget above $0.";
  else if (budget > MAX_BUDGET) errors.budget = "Enter a budget of $1,000,000 or less.";

  if (Object.keys(errors).length > 0) return { submitted: true, values, errors, answers: null };

  return {
    submitted: true,
    values,
    errors,
    answers: {
      sportId,
      level: values.level as ExperienceLevel,
      budget,
      preference: values.preference || null,
    },
  };
}

/** The page address for a set of answers. With `edit`, it reopens the form instead of the results. */
export function answersHref(values: QuestionnaireValues, edit = false) {
  const params = new URLSearchParams();
  if (edit) params.set("edit", "1");
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value);
  const search = params.toString();
  return search ? `/gear-finder?${search}` : "/gear-finder";
}
