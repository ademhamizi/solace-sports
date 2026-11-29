import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { product, productVariant } from "@/server/db/schema";
import { addCatalog, addProduct, type Catalog } from "@/server/db/seed/loaders";
import { type CatalogQuery, parseCatalogQuery } from "@/server/modules/catalog/filters";
import { catalogFacets, listProducts, sortSizes } from "@/server/modules/catalog/search";

// The "shared test products" every Section IX.A catalogue test case starts from, and nothing else.
let catalog: Catalog;

beforeAll(async () => {
  catalog = await addCatalog(["Footwear", "Equipment"], ["Running", "Football", "Tennis"]);
  await addProduct(
    {
      name: "Running shoes",
      brand: "Nike",
      gender: "MEN",
      category: "Footwear",
      sport: "Running",
      price: "80.00",
      variants: [["42", "Black", 10]],
    },
    catalog,
    "RS",
  );
  await addProduct(
    {
      name: "Football",
      brand: "Adidas",
      category: "Equipment",
      sport: "Football",
      price: "25.00",
      variants: [["5", "White", 3]],
    },
    catalog,
    "FB",
  );
  await addProduct(
    {
      name: "Tennis racket",
      brand: "Wilson",
      category: "Equipment",
      sport: "Tennis",
      price: "120.00",
      variants: [["One size", "Blue", 0]],
    },
    catalog,
    "TR",
  );
});

const names = async (query: CatalogQuery = {}) => (await listProducts(query)).rows.map((row) => row.name);

describe("FR-CUS-09 browse by category", () => {
  it("TC-CUS-09-01 browses by product type, then by gender", async () => {
    const footwear = await names({ category: catalog.categoryId("Footwear") });
    expect(footwear).toContain("Running shoes");
    expect(footwear).not.toContain("Football");
    expect(footwear).not.toContain("Tennis racket");

    expect(await names({ category: catalog.categoryId("Footwear"), gender: "MEN" })).toEqual(["Running shoes"]);
  });
});

describe("FR-CUS-10 browse by sport", () => {
  it("TC-CUS-10-01 shows only the chosen sport's products", async () => {
    expect(await names({ sport: catalog.sportId("Running") })).toEqual(["Running shoes"]);
    expect(await names({ sport: catalog.sportId("Football") })).toEqual(["Football"]);
  });
});

describe("FR-CUS-11 search by name", () => {
  it("TC-CUS-11-01 finds a product by its name", async () => {
    expect(await names({ q: "Running shoes" })).toContain("Running shoes");
  });

  it("TC-CUS-11-02 returns nothing for a name that matches no product", async () => {
    const result = await listProducts({ q: "xyz123" });
    expect(result.rows).toEqual([]);
    expect(result.total).toBe(0);
  });

  it("ignores case and treats % and _ as ordinary characters", async () => {
    expect(await names({ q: "running" })).toEqual(["Running shoes"]);
    expect(await names({ q: "%" })).toEqual([]);
    expect(await names({ q: "_" })).toEqual([]);
  });
});

describe("FR-CUS-12 filters", () => {
  it("TC-CUS-12-01 narrows the list by category, brand, and size with colour", async () => {
    expect(await names({ category: catalog.categoryId("Equipment") })).toEqual(["Football", "Tennis racket"]);
    expect(await names({ brand: "Nike" })).toEqual(["Running shoes"]);
    expect(await names({ size: "42", color: "Black" })).toEqual(["Running shoes"]);
  });

  it("TC-CUS-12-02 includes products priced exactly at the range limits", async () => {
    expect(await names({ min: 25, max: 80 })).toEqual(["Football", "Running shoes"]);
    expect(await names({ min: 26, max: 79 })).toEqual([]);
  });

  it("matches size and colour on the same variant", async () => {
    expect(await names({ size: "42", color: "White" })).toEqual([]);
  });

  it("accepts a price range typed the wrong way round", async () => {
    expect(await names({ min: 80, max: 25 })).toEqual(["Football", "Running shoes"]);
  });
});

describe("FR-CUS-13 sorting", () => {
  it("TC-CUS-13-01 sorts by price in both directions", async () => {
    expect(await names({ sort: "price-asc" })).toEqual(["Football", "Running shoes", "Tennis racket"]);
    expect(await names({ sort: "price-desc" })).toEqual(["Tennis racket", "Running shoes", "Football"]);
  });

  it("TC-CUS-13-02 sorts by name", async () => {
    expect(await names({ sort: "name" })).toEqual(["Football", "Running shoes", "Tennis racket"]);
  });

  it("lists by sport, then by type of product, when no order is chosen", async () => {
    const { rows } = await listProducts({});
    expect(rows.map((row) => [row.sport, row.category, row.name])).toEqual([
      ["Football", "Equipment", "Football"],
      ["Running", "Footwear", "Running shoes"],
      ["Tennis", "Equipment", "Tennis racket"],
    ]);
  });
});

describe("shop listing", () => {
  it("keeps out-of-stock products listed and marks them", async () => {
    const { rows } = await listProducts({});
    expect(Object.fromEntries(rows.map((row) => [row.name, row.inStock]))).toEqual({
      Football: true,
      "Running shoes": true,
      "Tennis racket": false,
    });
  });

  it("counts each product's colours so one photo can stand for all of them", async () => {
    const jacket = await addProduct(
      {
        name: "Colour test jacket",
        category: "Footwear",
        sport: "Running",
        price: "70.00",
        variants: [
          ["M", "Red", 2],
          ["L", "Red", 1],
          ["M", "Blue", 3],
          ["M", "Green", 1],
        ],
      },
      catalog,
      "CTJ",
    );
    const colours = async () => (await listProducts({ q: "Colour test" })).rows[0].colors;
    expect(await colours()).toBe(3);

    await db
      .update(productVariant)
      .set({ isActive: false })
      .where(and(eq(productVariant.productId, jacket.productId), eq(productVariant.color, "Green")));
    expect(await colours()).toBe(2);

    await db.delete(product).where(eq(product.productId, jacket.productId));
  });

  it("offers filter choices from what is on sale", async () => {
    const facets = await catalogFacets();
    expect(facets.categories.map((c) => c.name)).toEqual(["Equipment", "Footwear"]);
    expect(facets.brands).toEqual(["Adidas", "Nike", "Wilson"]);
    expect(facets.sizes).toEqual(["5", "42", "One size"]);
    expect(facets.colors).toEqual(["Black", "Blue", "White"]);
  });

  it("orders sizes the way a shopper reads them", () => {
    expect(sortSizes(["XL", "42", "S", "One size", "40.5", "M"])).toEqual(["40.5", "42", "S", "M", "XL", "One size"]);
  });

  it("lists unisex products under Men and Women", async () => {
    await addProduct(
      {
        name: "Unisex headband",
        gender: "UNISEX",
        category: "Equipment",
        sport: "Tennis",
        price: "9.00",
        variants: [["One size", "Green", 5]],
      },
      catalog,
      "UHB",
    );
    expect(await names({ q: "headband", gender: "MEN" })).toEqual(["Unisex headband"]);
    expect(await names({ q: "headband", gender: "WOMEN" })).toEqual(["Unisex headband"]);
    expect(await names({ q: "headband", gender: "KIDS" })).toEqual([]);
  });

  it("drops malformed or empty values from the URL instead of failing", () => {
    expect(
      parseCatalogQuery({
        q: "  boots ",
        category: "abc",
        sport: "",
        gender: "ROBOTS",
        min: "",
        max: "80",
        sort: "random",
        page: ["2", "3"],
      }),
    ).toEqual({ q: "boots", max: 80 });
  });

  it("hides inactive products and products with no active size or colour", async () => {
    const hidden = await addProduct(
      { name: "Retired spikes", category: "Footwear", sport: "Running", price: "50.00", variants: [["41", "Red", 4]] },
      catalog,
      "HID",
    );
    expect(await names({ q: "Retired" })).toEqual(["Retired spikes"]);

    await db.update(productVariant).set({ isActive: false }).where(eq(productVariant.productId, hidden.productId));
    expect(await names({ q: "Retired" })).toEqual([]);

    await db.update(productVariant).set({ isActive: true }).where(eq(productVariant.productId, hidden.productId));
    await db.update(product).set({ isActive: false }).where(eq(product.productId, hidden.productId));
    expect(await names({ q: "Retired" })).toEqual([]);
  });
});
