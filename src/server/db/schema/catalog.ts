import { sql } from "drizzle-orm";
import { boolean, check, index, integer, numeric, pgTable, timestamp, unique, varchar } from "drizzle-orm/pg-core";

export const genders = ["MEN", "WOMEN", "UNISEX", "KIDS"] as const;

export const category = pgTable("category", {
  categoryId: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: varchar({ length: 60 }).notNull().unique(),
  isActive: boolean().notNull().default(true),
});

export const sport = pgTable("sport", {
  sportId: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: varchar({ length: 60 }).notNull().unique(),
  isActive: boolean().notNull().default(true),
});

export const product = pgTable(
  "product",
  {
    productId: integer().primaryKey().generatedAlwaysAsIdentity(),
    categoryId: integer()
      .notNull()
      .references(() => category.categoryId, { onDelete: "restrict" }),
    sportId: integer()
      .notNull()
      .references(() => sport.sportId, { onDelete: "restrict" }),
    name: varchar({ length: 120 }).notNull(),
    brand: varchar({ length: 60 }),
    gender: varchar({ length: 10, enum: genders }),
    description: varchar({ length: 2000 }),
    price: numeric({ precision: 10, scale: 2 }).notNull(),
    imageUrl: varchar({ length: 500 }),
    lowStockThreshold: integer().notNull().default(5),
    isActive: boolean().notNull().default(true),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("ck_product_price", sql`${t.price} >= 0`),
    check("ck_product_threshold", sql`${t.lowStockThreshold} >= 0`),
    check("ck_product_gender", sql`${t.gender} in ('MEN', 'WOMEN', 'UNISEX', 'KIDS')`),
    index().on(t.categoryId),
    index().on(t.sportId),
    index().on(t.brand),
  ],
);

export const productVariant = pgTable(
  "product_variant",
  {
    variantId: integer().primaryKey().generatedAlwaysAsIdentity(),
    productId: integer()
      .notNull()
      .references(() => product.productId, { onDelete: "cascade" }),
    sku: varchar({ length: 40 }).notNull().unique(),
    size: varchar({ length: 20 }).notNull(),
    color: varchar({ length: 30 }).notNull(),
    stockQuantity: integer().notNull().default(0),
    isActive: boolean().notNull().default(true),
  },
  (t) => [
    unique("uq_variant_size_color").on(t.productId, t.size, t.color),
    check("ck_variant_stock", sql`${t.stockQuantity} >= 0`),
  ],
);
