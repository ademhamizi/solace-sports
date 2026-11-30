import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { product } from "@/server/db/schema";
import { addCatalog, addProduct, type ProductRow } from "@/server/db/seed/loaders";
import { getCart } from "@/server/modules/cart/cart";
import {
  addToWishlist,
  getWishlist,
  isInWishlist,
  moveToCart,
  removeFromWishlist,
  wishlistCount,
} from "@/server/modules/wishlist/wishlist";
import { createAccount } from "./helpers";

let shoes: ProductRow;
let football: ProductRow;
let other: ProductRow;
let customerId: number;

const variant = (item: ProductRow, size: string, color: string) =>
  item.variants.find((v) => v.size === size && v.color === color)!.variantId;

beforeAll(async () => {
  const catalog = await addCatalog(["Footwear", "Equipment"], ["Running", "Football"]);
  shoes = await addProduct(
    {
      name: "Running shoes",
      category: "Footwear",
      sport: "Running",
      price: "80.00",
      variants: [
        ["42", "Black", 3],
        ["43", "Black", 0],
      ],
    },
    catalog,
    "WRS",
  );
  football = await addProduct(
    { name: "Football", category: "Equipment", sport: "Football", price: "25.00", variants: [["5", "White", 20]] },
    catalog,
    "WFB",
  );
  other = await addProduct(
    {
      name: "Goalkeeper gloves",
      category: "Equipment",
      sport: "Football",
      price: "30.00",
      variants: [["9", "Green", 0]],
    },
    catalog,
    "WGK",
  );
});

beforeEach(async () => {
  customerId = (await createAccount()).accountId;
});

describe("Wishlist (FR-CUS-21)", () => {
  it("TC-CUS-21-01 adds Football to the wishlist and lists it", async () => {
    const result = await addToWishlist(customerId, football.productId);
    expect(result).toEqual({ ok: true, message: "Football was added to your wishlist." });

    const items = await getWishlist(customerId);
    expect(items.map((i) => i.name)).toEqual(["Football"]);
    expect(await isInWishlist(customerId, football.productId)).toBe(true);
  });

  it("TC-CUS-21-02 removes Football and leaves the wishlist empty", async () => {
    await addToWishlist(customerId, football.productId);
    expect((await removeFromWishlist(customerId, football.productId)).ok).toBe(true);
    expect(await getWishlist(customerId)).toEqual([]);
  });

  it("keeps one entry when the same product is saved twice", async () => {
    await addToWishlist(customerId, football.productId);
    await addToWishlist(customerId, football.productId);
    expect(await wishlistCount(customerId)).toBe(1);
  });

  it("refuses a product that is not on sale", async () => {
    const catalog = await addCatalog(["Hidden category"], ["Hidden sport"]);
    const hidden = await addProduct(
      {
        name: "Hidden",
        category: "Hidden category",
        sport: "Hidden sport",
        price: "1.00",
        variants: [["M", "Red", 5]],
      },
      catalog,
      "WHD",
    );
    await db.update(product).set({ isActive: false }).where(eq(product.productId, hidden.productId));
    expect(await addToWishlist(customerId, hidden.productId)).toEqual({
      ok: false,
      error: "This product is no longer available.",
    });
  });

  it("keeps each customer's wishlist separate", async () => {
    const someoneElse = (await createAccount()).accountId;
    await addToWishlist(someoneElse, football.productId);
    expect(await getWishlist(customerId)).toEqual([]);
    expect((await removeFromWishlist(customerId, football.productId)).ok).toBe(false);
    expect(await wishlistCount(someoneElse)).toBe(1);
  });

  it("marks a product with no stock left as out of stock", async () => {
    await addToWishlist(customerId, other.productId);
    const [entry] = await getWishlist(customerId);
    expect(entry).toMatchObject({ available: true, inStock: false });
  });
});

describe("Moving to the cart (FR-CUS-22)", () => {
  it("TC-CUS-22-01 moves Running shoes, size 42, Black, into the cart", async () => {
    await addToWishlist(customerId, shoes.productId);

    const result = await moveToCart(customerId, shoes.productId, variant(shoes, "42", "Black"));
    expect(result).toEqual({ ok: true, message: "Moved to your cart." });

    const cart = await getCart(customerId);
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]).toMatchObject({ name: "Running shoes", size: "42", color: "Black", quantity: 1 });
    expect(await getWishlist(customerId)).toEqual([]);
  });

  it("keeps the product in the wishlist when the size and colour is out of stock", async () => {
    await addToWishlist(customerId, shoes.productId);
    const result = await moveToCart(customerId, shoes.productId, variant(shoes, "43", "Black"));
    expect(result).toEqual({ ok: false, error: "This size and colour is out of stock." });
    expect(await isInWishlist(customerId, shoes.productId)).toBe(true);
    expect((await getCart(customerId)).items).toEqual([]);
  });

  it("refuses a size and colour from another product", async () => {
    await addToWishlist(customerId, shoes.productId);
    const result = await moveToCart(customerId, shoes.productId, variant(football, "5", "White"));
    expect(result).toEqual({ ok: false, error: "Choose a size and colour." });
  });

  it("refuses a product that is not in the wishlist", async () => {
    const result = await moveToCart(customerId, football.productId, variant(football, "5", "White"));
    expect(result).toEqual({ ok: false, error: "This product is not in your wishlist." });
  });
});
