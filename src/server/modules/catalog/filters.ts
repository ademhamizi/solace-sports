import { z } from "zod";
import { genders } from "@/server/db/schema";

export const sortOptions = ["name", "price-asc", "price-desc"] as const;
export type CatalogSort = (typeof sortOptions)[number];

export const sortLabels: Record<CatalogSort, string> = {
  name: "Name, A to Z",
  "price-asc": "Price, lowest first",
  "price-desc": "Price, highest first",
};

export const genderLabels: Record<(typeof genders)[number], string> = {
  MEN: "Men",
  WOMEN: "Women",
  UNISEX: "Unisex",
  KIDS: "Kids",
};

// Shop URLs are typed by hand and shared, so anything malformed is dropped rather than refused.
const blankToUndefined = (value: unknown) => (value === "" ? undefined : value);

const id = z.preprocess(blankToUndefined, z.coerce.number().int().positive().optional()).catch(undefined);
const price = z.preprocess(blankToUndefined, z.coerce.number().min(0).max(1_000_000).optional()).catch(undefined);
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined)
    .catch(undefined);

export const catalogQuerySchema = z.object({
  q: text(100),
  category: id,
  sport: id,
  gender: z.enum(genders).optional().catch(undefined),
  brand: text(60),
  size: text(20),
  color: text(30),
  min: price,
  max: price,
  sort: z.enum(sortOptions).optional().catch(undefined),
  page: z.preprocess(blankToUndefined, z.coerce.number().int().min(1).optional()).catch(undefined),
});

/** The shop's search, filters, sort and page, as they appear in the URL. */
export type CatalogQuery = Partial<z.infer<typeof catalogQuerySchema>>;

export const parseCatalogQuery = (params: Record<string, string | string[] | undefined>): CatalogQuery =>
  catalogQuerySchema.parse(params);
