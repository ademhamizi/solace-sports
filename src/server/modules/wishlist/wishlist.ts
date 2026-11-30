import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { category, product, productVariant, sport, wishlistItem } from "@/server/db/schema";
import { addToCart } from "@/server/modules/cart/cart";
import { sortSizes } from "@/server/modules/catalog/search";

export type WishlistResult = { ok: true; message: string } | { ok: false; error: string };

const onSale = and(eq(product.isActive, true), eq(category.isActive, true), eq(sport.isActive, true));

/** The product's name if it is on sale now: active, in an active category and sport. */
async function productOnSale(productId: number) {
  const [row] = await db
    .select({ name: product.name })
    .from(product)
    .innerJoin(category, eq(category.categoryId, product.categoryId))
    .innerJoin(sport, eq(sport.sportId, product.sportId))
    .where(and(eq(product.productId, productId), onSale));
  return row ?? null;
}

/** Saves a product to the customer's wishlist (FR-CUS-21). Saving it twice keeps one entry. */
export async function addToWishlist(customerId: number, productId: number): Promise<WishlistResult> {
  const item = await productOnSale(productId);
  if (!item) return { ok: false, error: "This product is no longer available." };

  await db.insert(wishlistItem).values({ customerId, productId }).onConflictDoNothing();
  return { ok: true, message: `${item.name} was added to your wishlist.` };
}

/** Takes a product off the customer's wishlist (FR-CUS-21). */
export async function removeFromWishlist(customerId: number, productId: number): Promise<WishlistResult> {
  const [removed] = await db
    .delete(wishlistItem)
    .where(and(eq(wishlistItem.customerId, customerId), eq(wishlistItem.productId, productId)))
    .returning({ productId: wishlistItem.productId });
  if (!removed) return { ok: false, error: "This product is not in your wishlist." };
  return { ok: true, message: "Removed from your wishlist." };
}

export async function isInWishlist(customerId: number, productId: number) {
  const [row] = await db
    .select({ productId: wishlistItem.productId })
    .from(wishlistItem)
    .where(and(eq(wishlistItem.customerId, customerId), eq(wishlistItem.productId, productId)));
  return Boolean(row);
}

/**
 * The wishlist, newest first, with today's price and every active size and colour (FR-CUS-22).
 * A product taken off sale stays listed as unavailable so the customer can remove it.
 */
export async function getWishlist(customerId: number) {
  const rows = await db
    .select({
      productId: product.productId,
      name: product.name,
      brand: product.brand,
      imageUrl: product.imageUrl,
      price: product.price,
      sport: sport.name,
      onSale: sql<boolean>`${product.isActive} and ${category.isActive} and ${sport.isActive}`,
      addedAt: wishlistItem.addedAt,
    })
    .from(wishlistItem)
    .innerJoin(product, eq(product.productId, wishlistItem.productId))
    .innerJoin(category, eq(category.categoryId, product.categoryId))
    .innerJoin(sport, eq(sport.sportId, product.sportId))
    .where(eq(wishlistItem.customerId, customerId))
    .orderBy(desc(wishlistItem.addedAt), asc(product.productId));

  const variants = rows.length
    ? await db
        .select({
          productId: productVariant.productId,
          variantId: productVariant.variantId,
          size: productVariant.size,
          color: productVariant.color,
          stock: productVariant.stockQuantity,
        })
        .from(productVariant)
        .where(
          and(
            inArray(
              productVariant.productId,
              rows.map((r) => r.productId),
            ),
            eq(productVariant.isActive, true),
          ),
        )
        .orderBy(asc(productVariant.variantId))
    : [];

  return rows.map((row) => {
    const own = variants.filter((v) => v.productId === row.productId);
    const order = sortSizes([...new Set(own.map((v) => v.size))]);
    const options = own
      .map(({ variantId, size, color, stock }) => ({ variantId, size, color, stock }))
      .sort((a, b) => a.color.localeCompare(b.color) || order.indexOf(a.size) - order.indexOf(b.size));
    const available = row.onSale && options.length > 0;
    return { ...row, variants: options, available, inStock: available && options.some((v) => v.stock > 0) };
  });
}

export type WishlistEntry = Awaited<ReturnType<typeof getWishlist>>[number];

/**
 * Moves a wishlist product into the cart in the chosen size and colour (FR-CUS-22).
 * The product leaves the wishlist only once it is in the cart.
 */
export async function moveToCart(customerId: number, productId: number, variantId: number): Promise<WishlistResult> {
  if (!(await isInWishlist(customerId, productId)))
    return { ok: false, error: "This product is not in your wishlist." };

  const [variant] = await db
    .select({ productId: productVariant.productId })
    .from(productVariant)
    .where(eq(productVariant.variantId, variantId));
  if (!variant || variant.productId !== productId) return { ok: false, error: "Choose a size and colour." };

  const added = await addToCart(customerId, variantId, 1);
  if (!added.ok) return added;

  await removeFromWishlist(customerId, productId);
  return { ok: true, message: "Moved to your cart." };
}

/** Number of saved products for the header. */
export async function wishlistCount(customerId: number) {
  const [row] = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(wishlistItem)
    .where(eq(wishlistItem.customerId, customerId));
  return row?.count ?? 0;
}
