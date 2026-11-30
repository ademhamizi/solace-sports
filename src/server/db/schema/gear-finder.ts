import { sql } from "drizzle-orm";
import { boolean, check, index, integer, numeric, pgTable, primaryKey, varchar } from "drizzle-orm/pg-core";
import { staff } from "./accounts";
import { category, product, sport } from "./catalog";

export const experienceLevels = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;

export const recommendationRule = pgTable(
  "recommendation_rule",
  {
    ruleId: integer().primaryKey().generatedAlwaysAsIdentity(),
    sportId: integer()
      .notNull()
      .references(() => sport.sportId, { onDelete: "cascade" }),
    experienceLevel: varchar({ length: 12, enum: experienceLevels }).notNull(),
    budgetMin: numeric({ precision: 10, scale: 2 }).notNull(),
    budgetMax: numeric({ precision: 10, scale: 2 }).notNull(),
    /** The questionnaire preference this rule answers, such as "Cushioning". Empty means any preference (FR-CUS-37). */
    preference: varchar({ length: 40 }),
    isActive: boolean().notNull().default(true),
    updatedBy: integer().references(() => staff.staffId, { onDelete: "set null" }),
  },
  (t) => [
    check("ck_rule_level", sql`${t.experienceLevel} in ('BEGINNER', 'INTERMEDIATE', 'ADVANCED')`),
    check("ck_rule_budget", sql`${t.budgetMin} >= 0 and ${t.budgetMax} >= ${t.budgetMin}`),
    index().on(t.sportId),
  ],
);

export const ruleProduct = pgTable(
  "rule_product",
  {
    ruleId: integer()
      .notNull()
      .references(() => recommendationRule.ruleId, { onDelete: "cascade" }),
    productId: integer()
      .notNull()
      .references(() => product.productId, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.ruleId, t.productId] }), index().on(t.productId)],
);

export const ruleCategory = pgTable(
  "rule_category",
  {
    ruleId: integer()
      .notNull()
      .references(() => recommendationRule.ruleId, { onDelete: "cascade" }),
    categoryId: integer()
      .notNull()
      .references(() => category.categoryId, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.ruleId, t.categoryId] }), index().on(t.categoryId)],
);
