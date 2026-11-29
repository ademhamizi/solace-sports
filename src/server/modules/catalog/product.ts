import { and, asc, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { category, product, productVariant, sport } from "@/server/db/schema";
import { sortSizes } from "./search";

/**
 * One product as a customer sees it (FR-CUS-14): photo, description, price, and every
 * active size and colour with its stock. Null when the product is not on sale.
 */
export async function getProduct(productId: number) {
  const [item] = await db
    .select({
      productId: product.productId,
      name: product.name,
      brand: product.brand,
      gender: product.gender,
      description: product.description,
      price: product.price,
      imageUrl: product.imageUrl,
      lowStockThreshold: product.lowStockThreshold,
      category: category.name,
      categoryId: category.categoryId,
      sport: sport.name,
      sportId: sport.sportId,
    })
    .from(product)
    .innerJoin(category, eq(category.categoryId, product.categoryId))
    .innerJoin(sport, eq(sport.sportId, product.sportId))
    .where(
      and(
        eq(product.productId, productId),
        eq(product.isActive, true),
        eq(category.isActive, true),
        eq(sport.isActive, true),
      ),
    );
  if (!item) return null;

  const variants = await db
    .select({
      variantId: productVariant.variantId,
      size: productVariant.size,
      color: productVariant.color,
      stock: productVariant.stockQuantity,
    })
    .from(productVariant)
    .where(and(eq(productVariant.productId, productId), eq(productVariant.isActive, true)))
    .orderBy(asc(productVariant.variantId));
  if (variants.length === 0) return null;

  return {
    ...item,
    variants,
    colors: [...new Set(variants.map((v) => v.color))],
    sizes: sortSizes([...new Set(variants.map((v) => v.size))]),
  };
}

export type ProductDetails = NonNullable<Awaited<ReturnType<typeof getProduct>>>;
export type ProductVariantOption = ProductDetails["variants"][number];
