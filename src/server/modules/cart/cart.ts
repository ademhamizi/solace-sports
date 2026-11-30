import { and, asc, eq, sql } from "drizzle-orm";
import { db, type Executor } from "@/server/db";
import { cart, cartItem, category, product, productVariant, sport } from "@/server/db/schema";

/** Most of one size and colour a customer can put in the cart at once. */
export const MAX_PER_ITEM = 10;

export type CartResult = { ok: true } | { ok: false; error: string };

async function cartIdOf(customerId: number, tx: Executor = db) {
  const [row] = await tx
    .insert(cart)
    .values({ customerId })
    .onConflictDoUpdate({ target: cart.customerId, set: { updatedAt: sql`now()` } })
    .returning({ cartId: cart.cartId });
  return row.cartId;
}

/** The variant if it can be sold now: active, in an active product, category and sport. */
async function sellableVariant(variantId: number) {
  const [row] = await db
    .select({ stock: productVariant.stockQuantity, name: product.name })
    .from(productVariant)
    .innerJoin(product, eq(product.productId, productVariant.productId))
    .innerJoin(category, eq(category.categoryId, product.categoryId))
    .innerJoin(sport, eq(sport.sportId, product.sportId))
    .where(
      and(
        eq(productVariant.variantId, variantId),
        eq(productVariant.isActive, true),
        eq(product.isActive, true),
        eq(category.isActive, true),
        eq(sport.isActive, true),
      ),
    );
  return row ?? null;
}

const limitFor = (stock: number) => Math.min(stock, MAX_PER_ITEM);

/**
 * Adds a size and colour to the customer's cart (FR-CUS-15 to FR-CUS-17).
 * Adding something already in the cart raises its quantity, up to what is in stock.
 */
export async function addToCart(customerId: number, variantId: number, quantity: number): Promise<CartResult> {
  if (!Number.isInteger(quantity) || quantity < 1) return { ok: false, error: "Choose a quantity of at least 1." };

  const variant = await sellableVariant(variantId);
  if (!variant) return { ok: false, error: "Choose a size and colour." };
  if (variant.stock === 0) return { ok: false, error: "This size and colour is out of stock." };

  const cartId = await cartIdOf(customerId);
  const [current] = await db
    .select({ quantity: cartItem.quantity })
    .from(cartItem)
    .where(and(eq(cartItem.cartId, cartId), eq(cartItem.variantId, variantId)));

  const wanted = (current?.quantity ?? 0) + quantity;
  const limit = limitFor(variant.stock);
  if (wanted > limit) {
    const left = limit - (current?.quantity ?? 0);
    return {
      ok: false,
      error:
        left > 0
          ? `You can add ${left} more of this size and colour.`
          : `Your cart already holds the most you can buy of this size and colour (${limit}).`,
    };
  }

  await db
    .insert(cartItem)
    .values({ cartId, variantId, quantity: wanted })
    .onConflictDoUpdate({ target: [cartItem.cartId, cartItem.variantId], set: { quantity: wanted } });
  return { ok: true };
}

/**
 * Adds several sizes and colours to the cart in one action, all or nothing (FR-CUS-45).
 * Nothing is added when any line is unavailable; the error names every such item.
 */
export async function addLinesToCart(
  customerId: number,
  lines: { variantId: number; quantity: number }[],
): Promise<CartResult> {
  if (lines.length === 0) return { ok: false, error: "There is nothing to add." };

  return db.transaction(async (tx) => {
    const cartId = await cartIdOf(customerId, tx);
    const problems: string[] = [];
    const writes: { variantId: number; quantity: number }[] = [];

    for (const line of lines) {
      const [row] = await tx
        .select({
          stock: productVariant.stockQuantity,
          name: product.name,
          size: productVariant.size,
          color: productVariant.color,
          onSale: sql<boolean>`${productVariant.isActive} and ${product.isActive} and ${category.isActive} and ${sport.isActive}`,
          inCart: sql<number>`coalesce((select ${cartItem.quantity} from ${cartItem}
            where ${cartItem.cartId} = ${cartId} and ${cartItem.variantId} = ${productVariant.variantId}), 0)`.mapWith(
            Number,
          ),
        })
        .from(productVariant)
        .innerJoin(product, eq(product.productId, productVariant.productId))
        .innerJoin(category, eq(category.categoryId, product.categoryId))
        .innerJoin(sport, eq(sport.sportId, product.sportId))
        .where(eq(productVariant.variantId, line.variantId));

      const wanted = (row?.inCart ?? 0) + line.quantity;
      if (!row || !row.onSale || row.stock === 0)
        problems.push(row ? `${row.name} (${row.size}, ${row.color})` : "An item");
      else if (wanted > limitFor(row.stock)) problems.push(`${row.name} (${row.size}, ${row.color})`);
      else writes.push({ variantId: line.variantId, quantity: wanted });
    }

    if (problems.length > 0) {
      return { ok: false, error: `Not enough stock for: ${problems.join(", ")}. Nothing was added.` };
    }

    for (const { variantId, quantity } of writes) {
      await tx
        .insert(cartItem)
        .values({ cartId, variantId, quantity })
        .onConflictDoUpdate({ target: [cartItem.cartId, cartItem.variantId], set: { quantity } });
    }
    return { ok: true };
  });
}

/** Changes a cart line's quantity; zero removes it (FR-CUS-18). */
export async function setCartQuantity(customerId: number, variantId: number, quantity: number): Promise<CartResult> {
  if (!Number.isInteger(quantity) || quantity < 0) return { ok: false, error: "Enter a whole number." };
  const cartId = await cartIdOf(customerId);
  if (quantity === 0) return removeFromCart(customerId, variantId);

  const variant = await sellableVariant(variantId);
  if (!variant || variant.stock === 0) return { ok: false, error: "This item is no longer available. Remove it." };
  const limit = limitFor(variant.stock);
  if (quantity > limit) return { ok: false, error: `Only ${limit} available in this size and colour.` };

  await db
    .update(cartItem)
    .set({ quantity })
    .where(and(eq(cartItem.cartId, cartId), eq(cartItem.variantId, variantId)));
  return { ok: true };
}

export async function removeFromCart(customerId: number, variantId: number): Promise<CartResult> {
  const cartId = await cartIdOf(customerId);
  await db.delete(cartItem).where(and(eq(cartItem.cartId, cartId), eq(cartItem.variantId, variantId)));
  return { ok: true };
}

/**
 * The cart with today's prices and stock (FR-CUS-19, FR-CUS-20). A line is `available`
 * when it can still be bought in the quantity asked for.
 */
export async function getCart(customerId: number, tx: Executor = db) {
  const lines = await tx
    .select({
      variantId: cartItem.variantId,
      quantity: cartItem.quantity,
      productId: product.productId,
      name: product.name,
      brand: product.brand,
      imageUrl: product.imageUrl,
      price: product.price,
      size: productVariant.size,
      color: productVariant.color,
      stock: productVariant.stockQuantity,
      onSale: sql<boolean>`${productVariant.isActive} and ${product.isActive} and ${category.isActive} and ${sport.isActive}`,
    })
    .from(cartItem)
    .innerJoin(cart, eq(cart.cartId, cartItem.cartId))
    .innerJoin(productVariant, eq(productVariant.variantId, cartItem.variantId))
    .innerJoin(product, eq(product.productId, productVariant.productId))
    .innerJoin(category, eq(category.categoryId, product.categoryId))
    .innerJoin(sport, eq(sport.sportId, product.sportId))
    .where(eq(cart.customerId, customerId))
    .orderBy(asc(cartItem.addedAt), asc(cartItem.variantId));

  const items = lines.map((line) => ({
    ...line,
    available: line.onSale && line.stock >= line.quantity,
    lineTotal: (Number(line.price) * line.quantity).toFixed(2),
  }));
  const total = items.reduce((sum, item) => sum + Number(item.lineTotal), 0).toFixed(2);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  return { items, total, count, ready: items.length > 0 && items.every((item) => item.available) };
}

export type Cart = Awaited<ReturnType<typeof getCart>>;
export type CartLine = Cart["items"][number];

/** Number of items for the header badge. */
export async function cartCount(customerId: number) {
  const [row] = await db
    .select({ count: sql<number>`coalesce(sum(${cartItem.quantity}), 0)`.mapWith(Number) })
    .from(cartItem)
    .innerJoin(cart, eq(cart.cartId, cartItem.cartId))
    .where(eq(cart.customerId, customerId));
  return row?.count ?? 0;
}
