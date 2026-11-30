import { and, asc, eq, exists, gte, isNotNull, isNull, lte, or, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/server/db";
import {
  category,
  product,
  productVariant,
  recommendationRule,
  ruleCategory,
  ruleProduct,
  sport,
} from "@/server/db/schema";
import { getProduct, type ProductDetails } from "@/server/modules/catalog/product";
import type { GearAnswers } from "./questionnaire";

/**
 * The Sports Gear Finder (FR-CUS-37 to FR-CUS-41). Recommendations come only from the rules
 * stored in the database (assumption A5, NFR-08), never from code.
 */

/** The choices the questionnaire offers: the sports of Shop by Sport, and the preferences active rules use. */
export async function questionnaireOptions() {
  const [sports, preferences] = await Promise.all([
    db
      .select({ id: sport.sportId, name: sport.name })
      .from(sport)
      .where(eq(sport.isActive, true))
      .orderBy(asc(sport.name)),
    db
      .selectDistinct({ preference: recommendationRule.preference })
      .from(recommendationRule)
      .innerJoin(sport, eq(sport.sportId, recommendationRule.sportId))
      .where(
        and(eq(recommendationRule.isActive, true), eq(sport.isActive, true), isNotNull(recommendationRule.preference)),
      ),
  ]);

  // "Cushioning" and "cushioning " are the same choice; keep the first spelling.
  const unique = new Map<string, string>();
  for (const { preference } of preferences) {
    const text = preference!.trim();
    if (text && !unique.has(text.toLowerCase())) unique.set(text.toLowerCase(), text);
  }

  return { sports, preferences: [...unique.values()].sort((a, b) => a.localeCompare(b)) };
}

export type QuestionnaireOptions = Awaited<ReturnType<typeof questionnaireOptions>>;

/** The rule's own sport, joined separately from the product's sport in the outer query. */
const ruleSport = alias(sport, "rule_sport");

/**
 * True for rules that fit the answers: active, same sport (still active) and level, a budget
 * range that covers the customer's budget, and either no preference or the one chosen.
 * "No preference" accepts every rule.
 */
function ruleFits(answers: GearAnswers): SQL {
  const budget = answers.budget.toFixed(2);
  return and(
    eq(recommendationRule.isActive, true),
    eq(recommendationRule.sportId, answers.sportId),
    eq(ruleSport.isActive, true),
    eq(recommendationRule.experienceLevel, answers.level),
    lte(recommendationRule.budgetMin, budget),
    gte(recommendationRule.budgetMax, budget),
    answers.preference
      ? or(
          isNull(recommendationRule.preference),
          sql`lower(trim(${recommendationRule.preference})) = lower(${answers.preference})`,
        )
      : undefined,
  )!;
}

/**
 * The products the rules recommend for these answers (FR-CUS-38), in a fixed order: cheapest
 * first, then by name, then by id, so the same answers always give the same list.
 *
 * A product qualifies when a fitting rule names it, or names its category and the product
 * belongs to the rule's sport. Using EXISTS lists each product once, however many rules pick it.
 * Only products a customer can buy are shown, priced at or under the budget.
 */
export async function recommendedProductIds(answers: GearAnswers): Promise<number[]> {
  const linkedDirectly = exists(
    db
      .select({ one: sql`1` })
      .from(ruleProduct)
      .innerJoin(recommendationRule, eq(recommendationRule.ruleId, ruleProduct.ruleId))
      .innerJoin(ruleSport, eq(ruleSport.sportId, recommendationRule.sportId))
      .where(and(eq(ruleProduct.productId, product.productId), ruleFits(answers))),
  );

  const linkedByCategory = exists(
    db
      .select({ one: sql`1` })
      .from(ruleCategory)
      .innerJoin(recommendationRule, eq(recommendationRule.ruleId, ruleCategory.ruleId))
      .innerJoin(ruleSport, eq(ruleSport.sportId, recommendationRule.sportId))
      .where(
        and(
          eq(ruleCategory.categoryId, product.categoryId),
          eq(recommendationRule.sportId, product.sportId),
          ruleFits(answers),
        ),
      ),
  );

  const hasActiveVariant = exists(
    db
      .select({ one: sql`1` })
      .from(productVariant)
      .where(and(eq(productVariant.productId, product.productId), eq(productVariant.isActive, true))),
  );

  const rows = await db
    .select({ productId: product.productId })
    .from(product)
    .innerJoin(category, eq(category.categoryId, product.categoryId))
    .innerJoin(sport, eq(sport.sportId, product.sportId))
    .where(
      and(
        eq(product.isActive, true),
        eq(category.isActive, true),
        eq(sport.isActive, true),
        hasActiveVariant,
        lte(product.price, answers.budget.toFixed(2)),
        or(linkedDirectly, linkedByCategory),
      ),
    )
    .orderBy(asc(product.price), asc(sql`lower(${product.name})`), asc(product.productId));

  return rows.map((row) => row.productId);
}

/** The recommendations with everything the results need: photo, price, sizes, colours and stock (FR-CUS-39, 41). */
export async function recommend(answers: GearAnswers): Promise<ProductDetails[]> {
  const ids = await recommendedProductIds(answers);
  const details = await Promise.all(ids.map((id) => getProduct(id)));
  return details.filter((item): item is ProductDetails => item !== null);
}
