import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { category, kit, kitItem, product, productVariant, sport } from "@/server/db/schema";
import { addLinesToCart } from "@/server/modules/cart/cart";
import type { CatalogQuery } from "@/server/modules/catalog/filters";
import { listProducts, sortSizes } from "@/server/modules/catalog/search";

export type KitResult = { ok: true; message: string } | { ok: false; error: string };

export const KIT_NAME_MAX = 80;
export const DEFAULT_KIT_NAME = "My kit";

const onSale = sql<boolean>`${productVariant.isActive} and ${product.isActive} and ${category.isActive} and ${sport.isActive}`;

function cleanName(name: string) {
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (!trimmed) return { ok: false as const, error: "Give your kit a name." };
  if (trimmed.length > KIT_NAME_MAX)
    return { ok: false as const, error: `Keep the name to ${KIT_NAME_MAX} characters.` };
  return { ok: true as const, name: trimmed };
}

/** The kit if it belongs to this customer (FR-CUS-34 applied to kits), otherwise null. */
async function ownKit(customerId: number, kitId: number) {
  if (!Number.isInteger(kitId)) return null;
  const [row] = await db
    .select({ kitId: kit.kitId, name: kit.name })
    .from(kit)
    .where(and(eq(kit.kitId, kitId), eq(kit.customerId, customerId)));
  return row ?? null;
}

const notFound = { ok: false, error: "This kit was not found." } as const;

/** Starts a new, empty kit with a name (FR-CUS-57). */
export async function createKit(customerId: number, name = DEFAULT_KIT_NAME) {
  const clean = cleanName(name);
  if (!clean.ok) return clean;
  const [row] = await db.insert(kit).values({ customerId, name: clean.name }).returning({ kitId: kit.kitId });
  return { ok: true as const, kitId: row.kitId };
}

/** Renames a saved kit (FR-CUS-57). */
export async function renameKit(customerId: number, kitId: number, name: string): Promise<KitResult> {
  if (!(await ownKit(customerId, kitId))) return notFound;
  const clean = cleanName(name);
  if (!clean.ok) return clean;
  await db.update(kit).set({ name: clean.name }).where(eq(kit.kitId, kitId));
  return { ok: true, message: "Kit saved." };
}

export async function deleteKit(customerId: number, kitId: number): Promise<KitResult> {
  if (!(await ownKit(customerId, kitId))) return notFound;
  await db.delete(kit).where(eq(kit.kitId, kitId));
  return { ok: true, message: "Kit deleted." };
}

/**
 * Adds one size and colour to a kit (FR-CUS-42). An out-of-stock size and colour is refused
 * (FR-CUS-43), and so is one already in the kit.
 */
export async function addToKit(customerId: number, kitId: number, variantId: number): Promise<KitResult> {
  if (!(await ownKit(customerId, kitId))) return notFound;
  if (!Number.isInteger(variantId)) return { ok: false, error: "Choose a size and colour." };

  const [variant] = await db
    .select({ name: product.name, stock: productVariant.stockQuantity, onSale })
    .from(productVariant)
    .innerJoin(product, eq(product.productId, productVariant.productId))
    .innerJoin(category, eq(category.categoryId, product.categoryId))
    .innerJoin(sport, eq(sport.sportId, product.sportId))
    .where(eq(productVariant.variantId, variantId));
  if (!variant || !variant.onSale) return { ok: false, error: "Choose a size and colour." };
  if (variant.stock === 0) return { ok: false, error: "This size and colour is out of stock." };

  const [added] = await db
    .insert(kitItem)
    .values({ kitId, variantId })
    .onConflictDoNothing()
    .returning({ variantId: kitItem.variantId });
  if (!added) return { ok: false, error: `${variant.name} in this size and colour is already in your kit.` };
  return { ok: true, message: `${variant.name} was added to your kit.` };
}

/** Takes one size and colour out of a kit (FR-CUS-44). */
export async function removeFromKit(customerId: number, kitId: number, variantId: number): Promise<KitResult> {
  if (!(await ownKit(customerId, kitId))) return notFound;
  await db.delete(kitItem).where(and(eq(kitItem.kitId, kitId), eq(kitItem.variantId, variantId)));
  return { ok: true, message: "Removed from your kit." };
}

/**
 * One kit with its items and total at today's prices (FR-CUS-44, FR-CUS-57). Null when the
 * kit does not exist or belongs to someone else.
 */
export async function getKit(customerId: number, kitId: number) {
  const owned = await ownKit(customerId, kitId);
  if (!owned) return null;

  const lines = await db
    .select({
      variantId: kitItem.variantId,
      quantity: kitItem.quantity,
      productId: product.productId,
      name: product.name,
      brand: product.brand,
      imageUrl: product.imageUrl,
      price: product.price,
      size: productVariant.size,
      color: productVariant.color,
      stock: productVariant.stockQuantity,
      onSale,
    })
    .from(kitItem)
    .innerJoin(productVariant, eq(productVariant.variantId, kitItem.variantId))
    .innerJoin(product, eq(product.productId, productVariant.productId))
    .innerJoin(category, eq(category.categoryId, product.categoryId))
    .innerJoin(sport, eq(sport.sportId, product.sportId))
    .where(eq(kitItem.kitId, kitId))
    .orderBy(asc(kitItem.addedAt), asc(kitItem.variantId));

  const items = lines.map((line) => ({
    ...line,
    available: line.onSale && line.stock >= line.quantity,
    lineTotal: (Number(line.price) * line.quantity).toFixed(2),
  }));
  const total = items.reduce((sum, item) => sum + Number(item.lineTotal), 0).toFixed(2);
  return { ...owned, items, total, ready: items.length > 0 && items.every((item) => item.available) };
}

export type KitDetails = NonNullable<Awaited<ReturnType<typeof getKit>>>;
export type KitLine = KitDetails["items"][number];

/** The customer's saved kits, newest first, with item count and total (FR-CUS-57). */
export async function listKits(customerId: number) {
  return db
    .select({
      kitId: kit.kitId,
      name: kit.name,
      createdAt: kit.createdAt,
      items: sql<number>`count(${kitItem.variantId})`.mapWith(Number),
      total: sql<string>`coalesce(sum(${product.price} * ${kitItem.quantity}), 0)::numeric(10, 2)::text`,
    })
    .from(kit)
    .leftJoin(kitItem, eq(kitItem.kitId, kit.kitId))
    .leftJoin(productVariant, eq(productVariant.variantId, kitItem.variantId))
    .leftJoin(product, eq(product.productId, productVariant.productId))
    .where(eq(kit.customerId, customerId))
    .groupBy(kit.kitId)
    .orderBy(desc(kit.createdAt), desc(kit.kitId));
}

/** Puts every item of the kit in the cart in one action, all or nothing (FR-CUS-45). */
export async function addKitToCart(customerId: number, kitId: number): Promise<KitResult> {
  const details = await getKit(customerId, kitId);
  if (!details) return notFound;
  if (details.items.length === 0) return { ok: false, error: "Your kit is empty. Add products first." };

  const result = await addLinesToCart(
    customerId,
    details.items.map(({ variantId, quantity }) => ({ variantId, quantity })),
  );
  if (!result.ok) return result;
  const count = details.items.length;
  return { ok: true, message: `${count} ${count === 1 ? "item" : "items"} from ${details.name} added to your cart.` };
}

/** Products to choose from while building a kit, each with its sizes and colours. */
export async function kitPicker(query: CatalogQuery, pageSize = 12) {
  const page = await listProducts(query, pageSize);
  const ids = page.rows.map((row) => row.productId);
  const variants = ids.length
    ? await db
        .select({
          productId: productVariant.productId,
          variantId: productVariant.variantId,
          size: productVariant.size,
          color: productVariant.color,
          stock: productVariant.stockQuantity,
        })
        .from(productVariant)
        .where(and(inArray(productVariant.productId, ids), eq(productVariant.isActive, true)))
    : [];

  return {
    ...page,
    rows: page.rows.map((row) => {
      const own = variants.filter((v) => v.productId === row.productId);
      const order = sortSizes([...new Set(own.map((v) => v.size))]);
      return {
        ...row,
        variants: own.sort((a, b) => a.color.localeCompare(b.color) || order.indexOf(a.size) - order.indexOf(b.size)),
      };
    }),
  };
}

export type KitPickerRow = Awaited<ReturnType<typeof kitPicker>>["rows"][number];
