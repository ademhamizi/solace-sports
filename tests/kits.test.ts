import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addCatalog, addProduct, type ProductRow } from "@/server/db/seed/loaders";
import { addToCart, getCart } from "@/server/modules/cart/cart";
import {
  addKitToCart,
  addToKit,
  createKit,
  deleteKit,
  getKit,
  kitPicker,
  listKits,
  removeFromKit,
  renameKit,
} from "@/server/modules/kits/kits";
import { createAccount } from "./helpers";

let jersey: ProductRow;
let shorts: ProductRow;
let football: ProductRow;
let boots: ProductRow;
let socks: ProductRow;
let customerId: number;

const variant = (item: ProductRow, size: string, color: string) =>
  item.variants.find((v) => v.size === size && v.color === color)!.variantId;

async function newKit(name = "Match day") {
  const result = await createKit(customerId, name);
  if (!result.ok) throw new Error(result.error);
  return result.kitId;
}

beforeAll(async () => {
  const catalog = await addCatalog(["Clothing", "Equipment", "Footwear", "Accessories"], ["Football", "Running"]);
  const add = (name: string, category: string, price: string, variants: [string, string, number][], sku: string) =>
    addProduct({ name, category, sport: "Football", price, variants }, catalog, sku);

  jersey = await add("Club Jersey", "Clothing", "25.00", [["M", "Red", 5]], "KJE");
  shorts = await add("Training Shorts", "Clothing", "30.00", [["M", "Black", 5]], "KSH");
  football = await add("Match Football", "Equipment", "40.00", [["5", "White", 10]], "KFB");
  boots = await add(
    "Strike Pro Football Boots",
    "Footwear",
    "120.00",
    [
      ["42", "Black", 8],
      ["43", "Black", 0],
    ],
    "KBO",
  );
  socks = await addProduct(
    {
      name: "Run Comfort Socks",
      category: "Accessories",
      sport: "Running",
      price: "12.00",
      variants: [["M", "White", 20]],
    },
    catalog,
    "KSO",
  );
});

beforeEach(async () => {
  customerId = (await createAccount()).accountId;
});

describe("Build Your Sports Kit (FR-CUS-42 to FR-CUS-45)", () => {
  it("TC-CUS-42-01 builds a kit of three products", async () => {
    const kitId = await newKit();
    for (const id of [variant(jersey, "M", "Red"), variant(shorts, "M", "Black"), variant(football, "5", "White")]) {
      expect((await addToKit(customerId, kitId, id)).ok).toBe(true);
    }
    const kit = await getKit(customerId, kitId);
    expect(kit?.items.map((i) => i.name)).toEqual(["Club Jersey", "Training Shorts", "Match Football"]);
  });

  it("TC-CUS-43-01 refuses boots in 43 Black (out of stock) and accepts 42 Black", async () => {
    const kitId = await newKit();
    expect(await addToKit(customerId, kitId, variant(boots, "43", "Black"))).toEqual({
      ok: false,
      error: "This size and colour is out of stock.",
    });
    expect((await addToKit(customerId, kitId, variant(boots, "42", "Black"))).ok).toBe(true);

    const kit = await getKit(customerId, kitId);
    expect(kit?.items.map((i) => `${i.size} ${i.color}`)).toEqual(["42 Black"]);
  });

  it("TC-CUS-44-01 updates the total as items are added and removed", async () => {
    const kitId = await newKit();
    const total = async () => (await getKit(customerId, kitId))!;

    await addToKit(customerId, kitId, variant(jersey, "M", "Red"));
    expect((await total()).total).toBe("25.00");

    await addToKit(customerId, kitId, variant(shorts, "M", "Black"));
    await addToKit(customerId, kitId, variant(football, "5", "White"));
    expect((await total()).items).toHaveLength(3);
    expect((await total()).total).toBe("95.00");

    await removeFromKit(customerId, kitId, variant(shorts, "M", "Black"));
    expect((await total()).items).toHaveLength(2);
    expect((await total()).total).toBe("65.00");

    await removeFromKit(customerId, kitId, variant(jersey, "M", "Red"));
    await removeFromKit(customerId, kitId, variant(football, "5", "White"));
    expect((await total()).items).toHaveLength(0);
    expect((await total()).total).toBe("0.00");
  });

  it("TC-CUS-45-01 adds the whole kit to a cart that already holds socks", async () => {
    await addToCart(customerId, variant(socks, "M", "White"), 1);
    const kitId = await newKit();
    await addToKit(customerId, kitId, variant(jersey, "M", "Red"));
    await addToKit(customerId, kitId, variant(shorts, "M", "Black"));
    await addToKit(customerId, kitId, variant(football, "5", "White"));

    const result = await addKitToCart(customerId, kitId);
    expect(result).toEqual({ ok: true, message: "3 items from Match day added to your cart." });

    const cart = await getCart(customerId);
    expect(cart.items.map((i) => `${i.name} ${i.size} ${i.color}`)).toEqual([
      "Run Comfort Socks M White",
      "Club Jersey M Red",
      "Training Shorts M Black",
      "Match Football 5 White",
    ]);
    expect(cart.total).toBe("107.00");
  });

  it("adds nothing to the cart when one kit item can no longer be bought", async () => {
    const kitId = await newKit();
    await addToKit(customerId, kitId, variant(jersey, "M", "Red"));
    await addToKit(customerId, kitId, variant(shorts, "M", "Black"));
    await addToCart(customerId, variant(shorts, "M", "Black"), 5);

    const result = await addKitToCart(customerId, kitId);
    expect(result).toEqual({
      ok: false,
      error: "Not enough stock for: Training Shorts (M, Black). Nothing was added.",
    });
    const cart = await getCart(customerId);
    expect(cart.items.map((i) => i.name)).toEqual(["Training Shorts"]);
  });

  it("refuses an empty kit and the same size and colour twice", async () => {
    const kitId = await newKit();
    expect(await addKitToCart(customerId, kitId)).toEqual({
      ok: false,
      error: "Your kit is empty. Add products first.",
    });
    await addToKit(customerId, kitId, variant(jersey, "M", "Red"));
    expect((await addToKit(customerId, kitId, variant(jersey, "M", "Red"))).ok).toBe(false);
  });

  it("lists products to choose from with their sizes and colours", async () => {
    const picker = await kitPicker({ q: "Strike Pro" });
    expect(picker.rows).toHaveLength(1);
    expect(picker.rows[0].variants.map((v) => [v.size, v.stock])).toEqual([
      ["42", 8],
      ["43", 0],
    ]);
  });
});

describe("Saved kits (FR-CUS-57)", () => {
  it("names, saves, reopens and edits a kit", async () => {
    const kitId = await newKit("Saturday league");
    await addToKit(customerId, kitId, variant(jersey, "M", "Red"));

    expect(await listKits(customerId)).toEqual([
      expect.objectContaining({ kitId, name: "Saturday league", items: 1, total: "25.00" }),
    ]);

    expect((await renameKit(customerId, kitId, "  Sunday   league ")).ok).toBe(true);
    await addToKit(customerId, kitId, variant(football, "5", "White"));

    const reopened = await getKit(customerId, kitId);
    expect(reopened).toMatchObject({ name: "Sunday league", total: "65.00" });
  });

  it("refuses a blank name", async () => {
    expect(await createKit(customerId, "   ")).toEqual({ ok: false, error: "Give your kit a name." });
  });

  it("keeps kits private to their owner", async () => {
    const kitId = await newKit();
    const stranger = (await createAccount()).accountId;

    expect(await getKit(stranger, kitId)).toBeNull();
    expect((await addToKit(stranger, kitId, variant(jersey, "M", "Red"))).ok).toBe(false);
    expect((await renameKit(stranger, kitId, "Mine now")).ok).toBe(false);
    expect((await deleteKit(stranger, kitId)).ok).toBe(false);
    expect(await listKits(stranger)).toEqual([]);
  });

  it("deletes a kit", async () => {
    const kitId = await newKit();
    expect((await deleteKit(customerId, kitId)).ok).toBe(true);
    expect(await getKit(customerId, kitId)).toBeNull();
  });
});
