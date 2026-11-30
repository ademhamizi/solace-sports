import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { type Actor, db, type Transaction, withActor } from "@/server/db";
import {
  account,
  category,
  experienceLevels,
  product,
  recommendationRule,
  ruleCategory,
  ruleProduct,
  sport,
} from "@/server/db/schema";
import { recordAudit } from "@/server/modules/audit/record";
import type { Result } from "@/server/result";
import { type ExperienceLevel, levelLabels, MAX_BUDGET } from "./questionnaire";

/**
 * The manager's side of the Sports Gear Finder (FR-MGR-28): add, edit, activate and
 * deactivate the recommendation rules the customer questionnaire reads (FR-CUS-38).
 *
 * Rules are never deleted, only deactivated, so the audit trail keeps pointing at them.
 * The customer Gear Finder queries these tables on every request, so a saved change
 * applies to the very next recommendation, with no cache to clear (NFR-08).
 *
 * There is no database trigger for rules, so each write records its own audit entry
 * inside the same `withActor` transaction: the entry exists only if the change does.
 */

export const MAX_LINKED_PRODUCTS = 200;
export const MAX_LINKED_CATEGORIES = 50;

type FieldErrors = Record<string, string>;

/** PostgreSQL error 23503: a linked product or category was deleted while the form was open. */
const isForeignKeyViolation = (error: unknown) => {
  const e = error as { code?: string; cause?: { code?: string } } | undefined;
  return (e?.code ?? e?.cause?.code) === "23503";
};

function fieldErrorsOf(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0]);
    errors[key] ??= issue.message;
  }
  return errors;
}

const id = (message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,9}$/, message)
    .transform(Number);

/** An amount in dollars and cents, such as "0", "120" or "99.50", up to the questionnaire's limit. */
const amount = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label}.`)
    .regex(/^\d{1,7}(\.\d{1,2})?$/, `Enter the ${label} as an amount of 0 or more, like 50 or 99.50.`)
    .transform(Number)
    .refine((value) => value <= MAX_BUDGET, `Use a ${label} of $1,000,000 or less.`);

/** A list of ids from checkboxes: each one checked, repeats removed. */
const idList = (max: number, what: string) =>
  z
    .array(id(`Choose ${what} from the list.`))
    .transform((ids) => [...new Set(ids)])
    .refine((ids) => ids.length <= max, `Link at most ${max} ${what}.`);

const ruleSchema = z
  .object({
    sportId: id("Choose a sport."),
    experienceLevel: z.enum(experienceLevels, "Choose an experience level."),
    budgetMin: amount("minimum budget"),
    budgetMax: amount("maximum budget"),
    // "  Extra   grip " is stored as "Extra grip"; the customer side matches ignoring case.
    preference: z
      .string()
      .transform((value) => value.trim().replace(/\s+/g, " "))
      .pipe(z.string().max(40, "Use at most 40 characters."))
      .transform((value) => value || null),
    productIds: idList(MAX_LINKED_PRODUCTS, "products"),
    categoryIds: idList(MAX_LINKED_CATEGORIES, "categories"),
    isActive: z.boolean(),
  })
  .superRefine((rule, ctx) => {
    if (rule.budgetMax <= 0) {
      ctx.addIssue({ code: "custom", path: ["budgetMax"], message: "Enter a maximum budget above $0." });
    } else if (rule.budgetMax < rule.budgetMin) {
      ctx.addIssue({
        code: "custom",
        path: ["budgetMax"],
        message: "The maximum budget must be the same as or more than the minimum.",
      });
    }
    if (rule.productIds.length === 0 && rule.categoryIds.length === 0) {
      ctx.addIssue({ code: "custom", path: ["links"], message: "Link at least one product or category." });
    }
  });

/** What the rule form sends. Every field arrives as text, as typed or ticked. */
export type RuleInput = {
  sportId: string;
  experienceLevel: string;
  budgetMin: string;
  budgetMax: string;
  preference: string;
  productIds: string[];
  categoryIds: string[];
  /** Only read when adding a rule; an existing rule changes status with `setRuleActive`. */
  isActive: boolean;
};

type ValidRule = z.output<typeof ruleSchema>;

type CurrentRule = { sportId: number; productIds: number[]; categoryIds: number[] };

/**
 * Checks the chosen sport, products and categories against the database.
 * New choices must be active; a link the rule already had may stay even if its
 * product or category was deactivated since, so an unrelated edit is not refused.
 * Products must belong to the rule's sport, like category links do on the customer side.
 */
async function checkReferences(rule: ValidRule, current: CurrentRule | null): Promise<FieldErrors> {
  const errors: FieldErrors = {};

  const [chosenSport] = await db
    .select({ name: sport.name, isActive: sport.isActive })
    .from(sport)
    .where(eq(sport.sportId, rule.sportId));
  if (!chosenSport) errors.sportId = "Choose a sport from the list.";
  else if (!chosenSport.isActive && current?.sportId !== rule.sportId) {
    errors.sportId = "This sport is inactive. Choose an active one.";
  }

  if (rule.productIds.length) {
    const rows = await db
      .select({ id: product.productId, name: product.name, sportId: product.sportId, isActive: product.isActive })
      .from(product)
      .where(inArray(product.productId, rule.productIds));
    const found = new Map(rows.map((row) => [row.id, row]));
    for (const productId of rule.productIds) {
      const row = found.get(productId);
      if (!row) {
        errors.productIds = "One of the chosen products no longer exists. Reload the page and choose again.";
        break;
      }
      if (row.sportId !== rule.sportId) {
        errors.productIds = `${row.name} belongs to another sport. Link only ${chosenSport?.name ?? "this sport's"} products.`;
        break;
      }
      if (!row.isActive && !current?.productIds.includes(productId)) {
        errors.productIds = `${row.name} is inactive. Choose an active product.`;
        break;
      }
    }
  }

  if (rule.categoryIds.length) {
    const rows = await db
      .select({ id: category.categoryId, name: category.name, isActive: category.isActive })
      .from(category)
      .where(inArray(category.categoryId, rule.categoryIds));
    const found = new Map(rows.map((row) => [row.id, row]));
    for (const categoryId of rule.categoryIds) {
      const row = found.get(categoryId);
      if (!row) {
        errors.categoryIds = "One of the chosen categories no longer exists. Reload the page and choose again.";
        break;
      }
      if (!row.isActive && !current?.categoryIds.includes(categoryId)) {
        errors.categoryIds = `${row.name} is inactive. Choose an active category.`;
        break;
      }
    }
  }

  return errors;
}

async function currentRule(ruleId: number): Promise<CurrentRule | null> {
  const [rule] = await db
    .select({ sportId: recommendationRule.sportId })
    .from(recommendationRule)
    .where(eq(recommendationRule.ruleId, ruleId));
  if (!rule) return null;
  const [products, categories] = await Promise.all([
    db.select({ id: ruleProduct.productId }).from(ruleProduct).where(eq(ruleProduct.ruleId, ruleId)),
    db.select({ id: ruleCategory.categoryId }).from(ruleCategory).where(eq(ruleCategory.ruleId, ruleId)),
  ]);
  return { sportId: rule.sportId, productIds: products.map((p) => p.id), categoryIds: categories.map((c) => c.id) };
}

/** One line that tells a person reading the audit log what the rule said. */
async function summarize(tx: Transaction, ruleId: number) {
  const [rule] = await tx
    .select({
      sport: sport.name,
      level: recommendationRule.experienceLevel,
      budgetMin: recommendationRule.budgetMin,
      budgetMax: recommendationRule.budgetMax,
      preference: recommendationRule.preference,
      products:
        sql<number>`(select count(*) from ${ruleProduct} where ${ruleProduct.ruleId} = ${recommendationRule.ruleId})`.mapWith(
          Number,
        ),
      categories:
        sql<number>`(select count(*) from ${ruleCategory} where ${ruleCategory.ruleId} = ${recommendationRule.ruleId})`.mapWith(
          Number,
        ),
    })
    .from(recommendationRule)
    .innerJoin(sport, eq(sport.sportId, recommendationRule.sportId))
    .where(eq(recommendationRule.ruleId, ruleId));
  return [
    rule.sport,
    levelLabels[rule.level as ExperienceLevel],
    `$${rule.budgetMin}–$${rule.budgetMax}`,
    rule.preference ?? "any preference",
    `${rule.products} product${rule.products === 1 ? "" : "s"}`,
    `${rule.categories} categor${rule.categories === 1 ? "y" : "ies"}`,
  ].join(" · ");
}

async function replaceLinks(tx: Transaction, ruleId: number, rule: ValidRule) {
  await tx.delete(ruleProduct).where(eq(ruleProduct.ruleId, ruleId));
  await tx.delete(ruleCategory).where(eq(ruleCategory.ruleId, ruleId));
  if (rule.productIds.length) {
    await tx.insert(ruleProduct).values(rule.productIds.map((productId) => ({ ruleId, productId })));
  }
  if (rule.categoryIds.length) {
    await tx.insert(ruleCategory).values(rule.categoryIds.map((categoryId) => ({ ruleId, categoryId })));
  }
}

/**
 * Adds a rule, or edits one when `ruleId` is given (FR-MGR-28). The rule and its links
 * are saved together, so customers never see a half-saved rule.
 */
export async function saveRule(
  actor: Actor,
  ruleId: number | null,
  input: RuleInput,
): Promise<Result<{ ruleId: number }>> {
  const parsed = ruleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  const rule = parsed.data;

  const current = ruleId === null ? null : await currentRule(ruleId);
  if (ruleId !== null && !current) return { ok: false, error: "We could not find that rule." };

  const references = await checkReferences(rule, current);
  if (Object.keys(references).length) return { ok: false, fieldErrors: references };

  const values = {
    sportId: rule.sportId,
    experienceLevel: rule.experienceLevel,
    budgetMin: rule.budgetMin.toFixed(2),
    budgetMax: rule.budgetMax.toFixed(2),
    preference: rule.preference,
    updatedBy: actor.accountId,
  };

  try {
    return await withActor(actor, async (tx): Promise<Result<{ ruleId: number }>> => {
      if (ruleId === null) {
        const [created] = await tx
          .insert(recommendationRule)
          .values({ ...values, isActive: rule.isActive })
          .returning({ ruleId: recommendationRule.ruleId });
        await replaceLinks(tx, created.ruleId, rule);
        const summary = await summarize(tx, created.ruleId);
        await recordAudit(
          {
            event: "GEAR_RULE_CREATED",
            accountId: actor.accountId,
            entityType: "RECOMMENDATION_RULE",
            entityId: created.ruleId,
            details: `Gear rule #${created.ruleId} (${rule.isActive ? "active" : "inactive"}): ${summary}`,
          },
          tx,
        );
        return { ok: true, ruleId: created.ruleId };
      }

      const before = await summarize(tx, ruleId);
      const updated = await tx
        .update(recommendationRule)
        .set(values)
        .where(eq(recommendationRule.ruleId, ruleId))
        .returning({ ruleId: recommendationRule.ruleId });
      if (updated.length === 0) return { ok: false, error: "We could not find that rule." };
      await replaceLinks(tx, ruleId, rule);
      const after = await summarize(tx, ruleId);
      await recordAudit(
        {
          event: "GEAR_RULE_CHANGED",
          accountId: actor.accountId,
          entityType: "RECOMMENDATION_RULE",
          entityId: ruleId,
          details: `Gear rule #${ruleId}`,
          oldValue: { rule: before },
          newValue: { rule: after },
        },
        tx,
      );
      return { ok: true, ruleId };
    });
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      return {
        ok: false,
        error: "A chosen product, category or sport was just removed. Reload the page and try again.",
      };
    }
    throw error;
  }
}

/**
 * Turns a rule on or off for the customer Gear Finder. There is deliberately no delete:
 * an inactive rule stops recommending at once but stays on record and can return.
 */
export async function setRuleActive(actor: Actor, ruleId: number, isActive: boolean): Promise<Result> {
  return withActor(actor, async (tx): Promise<Result> => {
    const [rule] = await tx
      .select({ isActive: recommendationRule.isActive })
      .from(recommendationRule)
      .where(eq(recommendationRule.ruleId, ruleId))
      .for("update");
    if (!rule) return { ok: false, error: "We could not find that rule." };
    if (rule.isActive === isActive) return { ok: true }; // A double click changes nothing and logs nothing.

    await tx
      .update(recommendationRule)
      .set({ isActive, updatedBy: actor.accountId })
      .where(eq(recommendationRule.ruleId, ruleId));
    await recordAudit(
      {
        event: "GEAR_RULE_STATUS_CHANGED",
        accountId: actor.accountId,
        entityType: "RECOMMENDATION_RULE",
        entityId: ruleId,
        details: `Gear rule #${ruleId}: ${await summarize(tx, ruleId)}`,
        oldValue: { status: rule.isActive ? "ACTIVE" : "INACTIVE" },
        newValue: { status: isActive ? "ACTIVE" : "INACTIVE" },
      },
      tx,
    );
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Reading rules for the office pages
// ---------------------------------------------------------------------------

export const ruleStatuses = ["all", "active", "inactive"] as const;
export type RuleStatusFilter = (typeof ruleStatuses)[number];

export type RuleListQuery = { status?: RuleStatusFilter; sportId?: number };

const levelOrder = sql`case ${recommendationRule.experienceLevel} when 'BEGINNER' then 1 when 'INTERMEDIATE' then 2 else 3 end`;

/** Every rule, active or not, with the names of what it links to. */
export async function listRules(query: RuleListQuery = {}) {
  const rules = await db
    .select({
      ruleId: recommendationRule.ruleId,
      sportId: recommendationRule.sportId,
      sport: sport.name,
      sportActive: sport.isActive,
      experienceLevel: recommendationRule.experienceLevel,
      budgetMin: recommendationRule.budgetMin,
      budgetMax: recommendationRule.budgetMax,
      preference: recommendationRule.preference,
      isActive: recommendationRule.isActive,
      updatedBy: account.fullName,
    })
    .from(recommendationRule)
    .innerJoin(sport, eq(sport.sportId, recommendationRule.sportId))
    .leftJoin(account, eq(account.accountId, recommendationRule.updatedBy))
    .where(
      and(
        query.status === "active" ? eq(recommendationRule.isActive, true) : undefined,
        query.status === "inactive" ? eq(recommendationRule.isActive, false) : undefined,
        query.sportId ? eq(recommendationRule.sportId, query.sportId) : undefined,
      ),
    )
    .orderBy(asc(sport.name), asc(levelOrder), asc(recommendationRule.budgetMin), asc(recommendationRule.ruleId));

  if (rules.length === 0) return [];
  const ids = rules.map((rule) => rule.ruleId);

  const [products, categories] = await Promise.all([
    db
      .select({ ruleId: ruleProduct.ruleId, name: product.name, isActive: product.isActive })
      .from(ruleProduct)
      .innerJoin(product, eq(product.productId, ruleProduct.productId))
      .where(inArray(ruleProduct.ruleId, ids))
      .orderBy(asc(product.name)),
    db
      .select({ ruleId: ruleCategory.ruleId, name: category.name, isActive: category.isActive })
      .from(ruleCategory)
      .innerJoin(category, eq(category.categoryId, ruleCategory.categoryId))
      .where(inArray(ruleCategory.ruleId, ids))
      .orderBy(asc(category.name)),
  ]);

  return rules.map((rule) => ({
    ...rule,
    experienceLevel: rule.experienceLevel as ExperienceLevel,
    products: products.filter((p) => p.ruleId === rule.ruleId),
    categories: categories.filter((c) => c.ruleId === rule.ruleId),
  }));
}

export type RuleRow = Awaited<ReturnType<typeof listRules>>[number];

/** One rule with the ids of its links, for the edit form. */
export async function getRule(ruleId: number) {
  const [rule] = await db
    .select({
      ruleId: recommendationRule.ruleId,
      sportId: recommendationRule.sportId,
      experienceLevel: recommendationRule.experienceLevel,
      budgetMin: recommendationRule.budgetMin,
      budgetMax: recommendationRule.budgetMax,
      preference: recommendationRule.preference,
      isActive: recommendationRule.isActive,
    })
    .from(recommendationRule)
    .where(eq(recommendationRule.ruleId, ruleId));
  if (!rule) return null;
  const links = (await currentRule(ruleId))!;
  return {
    ...rule,
    experienceLevel: rule.experienceLevel as ExperienceLevel,
    productIds: links.productIds,
    categoryIds: links.categoryIds,
  };
}

export type ManagedRule = NonNullable<Awaited<ReturnType<typeof getRule>>>;

/**
 * Everything the rule form can offer: all sports, categories and products with their
 * status (the form shows the active ones, plus inactive ones a rule already links to),
 * and the preferences other rules use, so managers reuse the same spelling.
 */
export async function ruleFormOptions() {
  const [sports, categories, products, preferences] = await Promise.all([
    db.select({ id: sport.sportId, name: sport.name, isActive: sport.isActive }).from(sport).orderBy(asc(sport.name)),
    db
      .select({ id: category.categoryId, name: category.name, isActive: category.isActive })
      .from(category)
      .orderBy(asc(category.name)),
    db
      .select({
        id: product.productId,
        name: product.name,
        price: product.price,
        sportId: product.sportId,
        category: category.name,
        isActive: product.isActive,
      })
      .from(product)
      .innerJoin(category, eq(category.categoryId, product.categoryId))
      .orderBy(asc(product.name)),
    db
      .selectDistinct({ preference: recommendationRule.preference })
      .from(recommendationRule)
      .where(isNotNull(recommendationRule.preference))
      .orderBy(asc(recommendationRule.preference)),
  ]);
  return { sports, categories, products, preferences: preferences.map((p) => p.preference!) };
}

export type RuleFormOptions = Awaited<ReturnType<typeof ruleFormOptions>>;
