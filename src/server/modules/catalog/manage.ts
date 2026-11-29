import { and, asc, count, eq, ilike, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { type Actor, db, withActor } from "@/server/db";
import { isUniqueViolation } from "@/server/db/errors";
import { category, genders, orderItem, product, productVariant, sport } from "@/server/db/schema";
import type { Result } from "@/server/result";

/**
 * The manager's side of the catalogue (Phase III Table 9, "Catalogue and search"):
 * products and prices (FR-MGR-02 to 04), variants (FR-MGR-05, 06), the low-stock
 * threshold (FR-MGR-09, 10), categories (FR-MGR-24) and sports (FR-MGR-25).
 *
 * Every write runs inside `withActor`, so the database triggers record which manager
 * changed a price, a threshold or a stock level in the audit log (FR-SYS-08).
 */

export const DEFAULT_THRESHOLD = 5;

/** PostgreSQL error 23503: a row another table still points at, such as an ordered variant. */
const isForeignKeyViolation = (error: unknown) => {
  const e = error as { code?: string; cause?: { code?: string } } | undefined;
  return (e?.code ?? e?.cause?.code) === "23503";
};

type FieldErrors = Record<string, string>;

/** Zod issues as one message per form field, keeping the first message for each. */
function fieldErrorsOf(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0]);
    errors[key] ??= issue.message;
  }
  return errors;
}

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => value || null);

/** A whole number written in a form field: "5" yes; "-1", "2.5" and "five" no (TC-MGR-10-02). */
const wholeNumber = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label}.`)
    .regex(/^\d+$/, `Enter the ${label} as a whole number of 0 or more.`)
    .transform(Number)
    .refine((value) => value <= max, `Use a ${label} of ${max.toLocaleString("en-US")} or less.`);

const id = (message: string) =>
  z
    .string()
    .trim()
    .min(1, message)
    .regex(/^\d{1,9}$/, message)
    .transform(Number);

/** A web address or a path to an image, such as /products/ball.jpg or images/rs-x1.jpg. */
const IMAGE = /^(https?:\/\/\S+|\/?[\w\-./]+\.(jpe?g|png|webp|avif|gif|svg))$/i;

// ---------------------------------------------------------------------------
// Products (FR-MGR-02, FR-MGR-03, FR-MGR-04, FR-MGR-10)
// ---------------------------------------------------------------------------

const productSchema = z.object({
  name: z.string().trim().min(1, "Enter the product name.").max(120, "Use at most 120 characters."),
  categoryId: id("Choose a category."),
  sportId: id("Choose a sport."),
  price: z
    .string()
    .trim()
    .min(1, "Enter the price.")
    .regex(/^\d{1,8}(\.\d{1,2})?$/, "Enter a valid price of 0 or more, like 35 or 35.50.")
    .transform((value) => Number(value).toFixed(2)),
  brand: optionalText(60, "Use at most 60 characters."),
  gender: z.union([z.enum(genders), z.literal("")]).transform((value) => value || null),
  description: optionalText(2000, "Use at most 2,000 characters."),
  imageUrl: optionalText(500, "Use at most 500 characters.").refine(
    (value) => value === null || IMAGE.test(value),
    "Enter a web address (https://…) or an image path such as /products/ball.jpg.",
  ),
  lowStockThreshold: z.preprocess(
    (value) => (value === "" ? undefined : value),
    wholeNumber("low-stock threshold", 10_000).optional(),
  ),
  isActive: z.boolean(),
});

/** What the product form sends. Every field arrives as text, as typed. */
export type ProductInput = {
  name: string;
  categoryId: string;
  sportId: string;
  price: string;
  brand: string;
  gender: string;
  description: string;
  imageUrl: string;
  /**
   * Left empty on a new product, it takes the default of five units (FR-MGR-09).
   * Left empty on an edit, the current threshold stays.
   */
  lowStockThreshold: string;
  isActive: boolean;
};

/** Checks that the chosen category and sport exist and are active (Manager Workflow 1, step 4). */
async function checkCategoryAndSport(categoryId: number, sportId: number): Promise<FieldErrors> {
  const [[c], [s]] = await Promise.all([
    db.select({ isActive: category.isActive }).from(category).where(eq(category.categoryId, categoryId)),
    db.select({ isActive: sport.isActive }).from(sport).where(eq(sport.sportId, sportId)),
  ]);
  const errors: FieldErrors = {};
  if (!c) errors.categoryId = "Choose a category from the list.";
  else if (!c.isActive) errors.categoryId = "This category is inactive. Choose an active one.";
  if (!s) errors.sportId = "Choose a sport from the list.";
  else if (!s.isActive) errors.sportId = "This sport is inactive. Choose an active one.";
  return errors;
}

/**
 * Adds a product, or edits one when `productId` is given (FR-MGR-02, FR-MGR-03).
 * A price or threshold change is written to the audit log by the database (FR-SYS-08).
 */
export async function saveProduct(
  actor: Actor,
  productId: number | null,
  input: ProductInput,
): Promise<Result<{ productId: number }>> {
  const parsed = productSchema.safeParse({ ...input, lowStockThreshold: input.lowStockThreshold.trim() });
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };

  const { lowStockThreshold, ...values } = parsed.data;
  const references = await checkCategoryAndSport(values.categoryId, values.sportId);
  if (Object.keys(references).length) return { ok: false, fieldErrors: references };

  if (productId === null) {
    const [created] = await withActor(actor, (tx) =>
      tx
        .insert(product)
        .values({ ...values, lowStockThreshold: lowStockThreshold ?? DEFAULT_THRESHOLD })
        .returning({ productId: product.productId }),
    );
    return { ok: true, productId: created.productId };
  }

  const updated = await withActor(actor, (tx) =>
    tx
      .update(product)
      .set(
        lowStockThreshold === undefined
          ? { ...values, updatedAt: new Date() }
          : { ...values, lowStockThreshold, updatedAt: new Date() },
      )
      .where(eq(product.productId, productId))
      .returning({ productId: product.productId }),
  );
  if (updated.length === 0) return { ok: false, error: "We could not find that product." };
  return { ok: true, productId };
}

/**
 * Changes only the low-stock threshold of a product (FR-MGR-10). It applies to every
 * size and colour of that product, because the marks are worked out from it.
 */
export async function setThreshold(actor: Actor, productId: number, input: string): Promise<Result> {
  const parsed = wholeNumber("low-stock threshold", 10_000).safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: { lowStockThreshold: parsed.error.issues[0].message } };

  const updated = await withActor(actor, (tx) =>
    tx
      .update(product)
      .set({ lowStockThreshold: parsed.data, updatedAt: new Date() })
      .where(eq(product.productId, productId))
      .returning({ productId: product.productId }),
  );
  if (updated.length === 0) return { ok: false, error: "We could not find that product." };
  return { ok: true };
}

/** Shows or hides a product in the store. Its orders keep pointing at it either way (FR-MGR-04). */
export async function setProductActive(actor: Actor, productId: number, isActive: boolean): Promise<Result> {
  const updated = await withActor(actor, (tx) =>
    tx
      .update(product)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(product.productId, productId))
      .returning({ productId: product.productId }),
  );
  if (updated.length === 0) return { ok: false, error: "We could not find that product." };
  return { ok: true };
}

/** How many order lines point at this product's sizes and colours. */
async function orderLinesOf(productId: number) {
  const [row] = await db
    .select({ total: count() })
    .from(orderItem)
    .innerJoin(productVariant, eq(productVariant.variantId, orderItem.variantId))
    .where(eq(productVariant.productId, productId));
  return row.total;
}

/**
 * Deletes a product that was never ordered. A product that appears in an order is
 * refused, and the manager is offered to deactivate it instead (FR-MGR-04).
 */
export async function deleteProduct(actor: Actor, productId: number): Promise<Result<{ name: string }>> {
  if ((await orderLinesOf(productId)) > 0) {
    return {
      ok: false,
      error:
        "This product appears in customer orders, so it cannot be deleted. Deactivate it instead: it leaves the store and the old orders keep showing it.",
    };
  }

  try {
    const [removed] = await withActor(actor, (tx) =>
      tx.delete(product).where(eq(product.productId, productId)).returning({ name: product.name }),
    );
    if (!removed) return { ok: false, error: "We could not find that product." };
    return { ok: true, name: removed.name };
  } catch (error) {
    // An order placed between the check and the delete still protects the product.
    if (isForeignKeyViolation(error)) {
      return { ok: false, error: "This product was just ordered, so it cannot be deleted. Deactivate it instead." };
    }
    throw error;
  }
}

export const productStatuses = ["all", "active", "inactive"] as const;
export type ProductStatusFilter = (typeof productStatuses)[number];

export type ProductListQuery = {
  search?: string;
  status?: ProductStatusFilter;
  categoryId?: number;
  sportId?: number;
};

/**
 * Every product, active or not, with its stock picture: how many sizes and colours are
 * out of stock or low on stock (FR-MGR-09). Inactive variants are left out of the counts.
 */
export async function listManagedProducts(query: ProductListQuery = {}) {
  const live = sql`${productVariant.isActive}`;
  const filters = [
    query.search ? or(ilike(product.name, `%${query.search}%`), ilike(product.brand, `%${query.search}%`)) : undefined,
    query.status === "active" ? eq(product.isActive, true) : undefined,
    query.status === "inactive" ? eq(product.isActive, false) : undefined,
    query.categoryId ? eq(product.categoryId, query.categoryId) : undefined,
    query.sportId ? eq(product.sportId, query.sportId) : undefined,
  ];

  return db
    .select({
      productId: product.productId,
      name: product.name,
      brand: product.brand,
      price: product.price,
      imageUrl: product.imageUrl,
      isActive: product.isActive,
      lowStockThreshold: product.lowStockThreshold,
      category: category.name,
      categoryActive: category.isActive,
      sport: sport.name,
      sportActive: sport.isActive,
      variants: sql<number>`count(${productVariant.variantId}) filter (where ${live})`.mapWith(Number),
      totalStock: sql<number>`coalesce(sum(${productVariant.stockQuantity}) filter (where ${live}), 0)`.mapWith(Number),
      outOfStock: sql<number>`count(*) filter (where ${live} and ${productVariant.stockQuantity} = 0)`.mapWith(Number),
      lowStock:
        sql<number>`count(*) filter (where ${live} and ${productVariant.stockQuantity} > 0 and ${productVariant.stockQuantity} <= ${product.lowStockThreshold})`.mapWith(
          Number,
        ),
    })
    .from(product)
    .innerJoin(category, eq(category.categoryId, product.categoryId))
    .innerJoin(sport, eq(sport.sportId, product.sportId))
    .leftJoin(productVariant, eq(productVariant.productId, product.productId))
    .where(and(...filters))
    .groupBy(product.productId, category.categoryId, sport.sportId)
    .orderBy(asc(product.name));
}

export type ManagedProductRow = Awaited<ReturnType<typeof listManagedProducts>>[number];

/** One product with all its sizes and colours, including inactive ones, for the edit page. */
export async function getManagedProduct(productId: number) {
  const [item] = await db.select().from(product).where(eq(product.productId, productId));
  if (!item) return null;

  const [variants, orderLines] = await Promise.all([
    db
      .select()
      .from(productVariant)
      .where(eq(productVariant.productId, productId))
      .orderBy(asc(productVariant.color), asc(productVariant.variantId)),
    orderLinesOf(productId),
  ]);
  return { ...item, variants, orderLines };
}

export type ManagedProduct = NonNullable<Awaited<ReturnType<typeof getManagedProduct>>>;

// ---------------------------------------------------------------------------
// Variants: size, colour, SKU, stock and active status (FR-MGR-05, FR-MGR-06)
// ---------------------------------------------------------------------------

const variantSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(1, "Enter the SKU.")
    .max(40, "Use at most 40 characters.")
    .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, "Use letters, numbers, dots and dashes only.")
    .transform((value) => value.toUpperCase()),
  size: z.string().trim().min(1, "Enter the size.").max(20, "Use at most 20 characters."),
  color: z.string().trim().min(1, "Enter the colour.").max(30, "Use at most 30 characters."),
  stockQuantity: wholeNumber("quantity", 1_000_000),
  isActive: z.boolean(),
});

export type VariantInput = {
  sku: string;
  size: string;
  color: string;
  stockQuantity: string;
  isActive: boolean;
};

const skuTaken = {
  ok: false,
  fieldErrors: { sku: "This SKU already exists. Each size and colour needs its own." },
} as const;
const comboTaken = {
  ok: false,
  fieldErrors: { size: "This product already has this size in this colour." },
} as const;

/**
 * Adds a size and colour to a product, or edits one when `variantId` is given (FR-MGR-05).
 * A duplicate SKU, or a size and colour the product already has, is refused (FR-MGR-06).
 * Stock changes are audited, and a manager's change closes that variant's open low-stock alert.
 */
export async function saveVariant(
  actor: Actor,
  productId: number,
  variantId: number | null,
  input: VariantInput,
): Promise<Result<{ variantId: number }>> {
  const parsed = variantSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) };
  const values = parsed.data;

  const [owner] = await db.select({ id: product.productId }).from(product).where(eq(product.productId, productId));
  if (!owner) return { ok: false, error: "We could not find that product." };

  const others = variantId === null ? undefined : ne(productVariant.variantId, variantId);
  const [sameSku] = await db
    .select({ id: productVariant.variantId })
    .from(productVariant)
    .where(and(sql`upper(${productVariant.sku}) = ${values.sku}`, others));
  if (sameSku) return skuTaken;

  const [sameCombo] = await db
    .select({ id: productVariant.variantId })
    .from(productVariant)
    .where(
      and(
        eq(productVariant.productId, productId),
        sql`lower(${productVariant.size}) = lower(${values.size})`,
        sql`lower(${productVariant.color}) = lower(${values.color})`,
        others,
      ),
    );
  if (sameCombo) return comboTaken;

  try {
    if (variantId === null) {
      const [created] = await withActor(actor, (tx) =>
        tx
          .insert(productVariant)
          .values({ productId, ...values })
          .returning({ variantId: productVariant.variantId }),
      );
      return { ok: true, variantId: created.variantId };
    }

    const updated = await withActor(actor, (tx) =>
      tx
        .update(productVariant)
        .set(values)
        .where(and(eq(productVariant.variantId, variantId), eq(productVariant.productId, productId)))
        .returning({ variantId: productVariant.variantId }),
    );
    if (updated.length === 0) return { ok: false, error: "We could not find that size and colour." };
    return { ok: true, variantId };
  } catch (error) {
    // Two managers saving at the same moment: the database's own unique rules still hold.
    if (isUniqueViolation(error)) {
      const [clash] = await db
        .select({ id: productVariant.variantId })
        .from(productVariant)
        .where(sql`upper(${productVariant.sku}) = ${values.sku}`);
      return clash ? skuTaken : comboTaken;
    }
    throw error;
  }
}

/** Lets customers choose a size and colour again, or stops them (FR-MGR-05). */
export async function setVariantActive(
  actor: Actor,
  productId: number,
  variantId: number,
  isActive: boolean,
): Promise<Result> {
  const updated = await withActor(actor, (tx) =>
    tx
      .update(productVariant)
      .set({ isActive })
      .where(and(eq(productVariant.variantId, variantId), eq(productVariant.productId, productId)))
      .returning({ variantId: productVariant.variantId }),
  );
  if (updated.length === 0) return { ok: false, error: "We could not find that size and colour." };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Categories and sports (FR-MGR-24, FR-MGR-25)
// ---------------------------------------------------------------------------

export type GroupKind = "category" | "sport";

export const groupLabels: Record<GroupKind, { one: string; many: string }> = {
  category: { one: "category", many: "categories" },
  sport: { one: "sport", many: "sports" },
};

const groupName = z.string().trim().min(1, "Enter a name.").max(60, "Use at most 60 characters.");

/** Categories or sports, active and inactive, with how many products each one holds. */
export async function listGroups(kind: GroupKind) {
  if (kind === "category") {
    return db
      .select({
        id: category.categoryId,
        name: category.name,
        isActive: category.isActive,
        products: count(product.productId),
      })
      .from(category)
      .leftJoin(product, eq(product.categoryId, category.categoryId))
      .groupBy(category.categoryId)
      .orderBy(asc(category.name));
  }
  return db
    .select({ id: sport.sportId, name: sport.name, isActive: sport.isActive, products: count(product.productId) })
    .from(sport)
    .leftJoin(product, eq(product.sportId, sport.sportId))
    .groupBy(sport.sportId)
    .orderBy(asc(sport.name));
}

export type GroupRow = Awaited<ReturnType<typeof listGroups>>[number];

/** The active categories and sports, for the product form's lists. */
export async function activeGroups() {
  const [categories, sports] = await Promise.all([
    db
      .select({ id: category.categoryId, name: category.name })
      .from(category)
      .where(eq(category.isActive, true))
      .orderBy(asc(category.name)),
    db
      .select({ id: sport.sportId, name: sport.name })
      .from(sport)
      .where(eq(sport.isActive, true))
      .orderBy(asc(sport.name)),
  ]);
  return { categories, sports };
}

async function nameTaken(kind: GroupKind, name: string, exceptId: number | null) {
  if (kind === "category") {
    const [row] = await db
      .select({ id: category.categoryId })
      .from(category)
      .where(
        and(sql`lower(${category.name}) = lower(${name})`, exceptId ? ne(category.categoryId, exceptId) : undefined),
      );
    return !!row;
  }
  const [row] = await db
    .select({ id: sport.sportId })
    .from(sport)
    .where(and(sql`lower(${sport.name}) = lower(${name})`, exceptId ? ne(sport.sportId, exceptId) : undefined));
  return !!row;
}

/** Creates a category or sport, or renames one when `id` is given. */
export async function saveGroup(actor: Actor, kind: GroupKind, id: number | null, input: string): Promise<Result> {
  const parsed = groupName.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: { name: parsed.error.issues[0].message } };
  const name = parsed.data;

  const taken = {
    ok: false,
    fieldErrors: { name: `A ${groupLabels[kind].one} with this name already exists.` },
  } as const;
  if (await nameTaken(kind, name, id)) return taken;

  try {
    const changed = await withActor(actor, async (tx) => {
      if (kind === "category") {
        return id === null
          ? tx.insert(category).values({ name }).returning({ id: category.categoryId })
          : tx.update(category).set({ name }).where(eq(category.categoryId, id)).returning({ id: category.categoryId });
      }
      return id === null
        ? tx.insert(sport).values({ name }).returning({ id: sport.sportId })
        : tx.update(sport).set({ name }).where(eq(sport.sportId, id)).returning({ id: sport.sportId });
    });
    if (changed.length === 0) return { ok: false, error: `We could not find that ${groupLabels[kind].one}.` };
    return { ok: true };
  } catch (error) {
    if (isUniqueViolation(error)) return taken;
    throw error;
  }
}

/**
 * Shows or hides a category or sport. Its products stay as they are, but customers no
 * longer see them while it is inactive, and it leaves the store's filters and Shop by Sport.
 */
export async function setGroupActive(actor: Actor, kind: GroupKind, id: number, isActive: boolean): Promise<Result> {
  const changed = await withActor(actor, (tx) =>
    kind === "category"
      ? tx.update(category).set({ isActive }).where(eq(category.categoryId, id)).returning({ id: category.categoryId })
      : tx.update(sport).set({ isActive }).where(eq(sport.sportId, id)).returning({ id: sport.sportId }),
  );
  if (changed.length === 0) return { ok: false, error: `We could not find that ${groupLabels[kind].one}.` };
  return { ok: true };
}
