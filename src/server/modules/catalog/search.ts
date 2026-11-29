import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gt,
  gte,
  ilike,
  inArray,
  isNotNull,
  lte,
  or,
  type SQL,
  type SQLWrapper,
  sql,
} from "drizzle-orm";
import { db } from "@/server/db";
import { category, product, productVariant, sport } from "@/server/db/schema";
import type { CatalogQuery } from "./filters";

export const PAGE_SIZE = 24;

const contains = (value: string) => `%${value.replace(/[%_\\]/g, "\\$&")}%`;
const sameText = (column: SQLWrapper, value: string) => sql`lower(${column}) = lower(${value})`;

/** True when the product has an active size and colour matching every extra condition. */
const hasVariant = (...extra: SQL[]) =>
  exists(
    db
      .select({ one: sql`1` })
      .from(productVariant)
      .where(and(eq(productVariant.productId, product.productId), eq(productVariant.isActive, true), ...extra)),
  );

function conditions(query: CatalogQuery): SQL[] {
  // Customers only see active products in active categories and sports, with at least one active variant.
  const where: SQL[] = [eq(product.isActive, true), eq(category.isActive, true), eq(sport.isActive, true)];

  if (query.q) where.push(or(ilike(product.name, contains(query.q)), ilike(product.brand, contains(query.q)))!);
  if (query.category) where.push(eq(product.categoryId, query.category));
  if (query.sport) where.push(eq(product.sportId, query.sport));
  if (query.brand) where.push(sameText(product.brand, query.brand));

  // Unisex gear belongs in both the men's and the women's lists.
  if (query.gender === "MEN" || query.gender === "WOMEN") where.push(inArray(product.gender, [query.gender, "UNISEX"]));
  else if (query.gender) where.push(eq(product.gender, query.gender));

  let { min, max } = query;
  if (min !== undefined && max !== undefined && min > max) [min, max] = [max, min];
  if (min !== undefined) where.push(gte(product.price, min.toFixed(2)));
  if (max !== undefined) where.push(lte(product.price, max.toFixed(2)));

  // Size and colour must be on the same variant: "42 in Black", not "a 42 and something Black".
  const variant: SQL[] = [];
  if (query.size) variant.push(sameText(productVariant.size, query.size));
  if (query.color) variant.push(sameText(productVariant.color, query.color));
  where.push(hasVariant(...variant));

  return where;
}

function ordering(sort: CatalogQuery["sort"]) {
  const byName = asc(sql`lower(${product.name})`);
  if (sort === "price-asc") return [asc(product.price), byName, asc(product.productId)];
  if (sort === "price-desc") return [desc(product.price), byName, asc(product.productId)];
  if (sort === "name") return [byName, asc(product.productId)];
  // Default: grouped the way the shop shows it, by sport, then by type of product.
  return [asc(sport.name), asc(category.name), byName, asc(product.productId)];
}

/**
 * One page of the shop (FR-CUS-09 to FR-CUS-13). Out-of-stock products stay listed and say so.
 * `pageSize` is for the grouped view, which shows every product on one page.
 */
export async function listProducts(query: CatalogQuery, pageSize = PAGE_SIZE) {
  const page = Math.max(1, query.page ?? 1);
  const where = and(...conditions(query));

  const rows = await db
    .select({
      productId: product.productId,
      name: product.name,
      brand: product.brand,
      gender: product.gender,
      price: product.price,
      imageUrl: product.imageUrl,
      category: category.name,
      sport: sport.name,
      inStock: hasVariant(gt(productVariant.stockQuantity, 0)).mapWith(Boolean),
      // One photo per product; the card mentions the other colours instead.
      colors: sql<number>`(select count(distinct ${productVariant.color}) from ${productVariant}
        where ${productVariant.productId} = ${product.productId} and ${productVariant.isActive})`.mapWith(Number),
    })
    .from(product)
    .innerJoin(category, eq(category.categoryId, product.categoryId))
    .innerJoin(sport, eq(sport.sportId, product.sportId))
    .where(where)
    .orderBy(...ordering(query.sort))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const [{ total }] = await db
    .select({ total: count() })
    .from(product)
    .innerJoin(category, eq(category.categoryId, product.categoryId))
    .innerJoin(sport, eq(sport.sportId, product.sportId))
    .where(where);

  return { rows, total, page, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

export type ProductCard = Awaited<ReturnType<typeof listProducts>>["rows"][number];

const apparelSizes = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"];

/** Shoe sizes in number order, then clothing sizes from small to large, then anything else. */
export function sortSizes(sizes: string[]) {
  const rank = (size: string) => {
    if (/^\d+(\.\d+)?$/.test(size)) return [0, Number(size)] as const;
    const apparel = apparelSizes.indexOf(size.toUpperCase());
    return apparel >= 0 ? ([1, apparel] as const) : ([2, 0] as const);
  };
  return [...sizes].sort((a, b) => {
    const [groupA, valueA] = rank(a);
    const [groupB, valueB] = rank(b);
    return groupA - groupB || valueA - valueB || a.localeCompare(b);
  });
}

/** The choices offered by the shop's filters, taken from what is on sale. */
export async function catalogFacets() {
  const onSale = and(eq(product.isActive, true), eq(productVariant.isActive, true));

  const [categories, sports, brands, variants] = await Promise.all([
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
    db
      .selectDistinct({ brand: product.brand })
      .from(product)
      .where(and(eq(product.isActive, true), isNotNull(product.brand)))
      .orderBy(asc(product.brand)),
    db
      .selectDistinct({ size: productVariant.size, color: productVariant.color })
      .from(productVariant)
      .innerJoin(product, eq(product.productId, productVariant.productId))
      .where(onSale),
  ]);

  return {
    categories,
    sports,
    brands: brands.map((row) => row.brand!),
    sizes: sortSizes([...new Set(variants.map((v) => v.size))]),
    colors: [...new Set(variants.map((v) => v.color))].sort((a, b) => a.localeCompare(b)),
  };
}

export type CatalogFacets = Awaited<ReturnType<typeof catalogFacets>>;
