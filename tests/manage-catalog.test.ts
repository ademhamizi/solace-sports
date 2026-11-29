import { and, desc, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { stockMark } from "@/lib/stock-mark";
import { db, withActor } from "@/server/db";
import { auditLog, category, orderItem, product, productVariant, sport, stockAlert } from "@/server/db/schema";
import { getProduct } from "@/server/modules/catalog/product";
import {
  activeGroups,
  deleteProduct,
  getManagedProduct,
  listGroups,
  listManagedProducts,
  type ProductInput,
  saveGroup,
  saveProduct,
  saveVariant,
  setGroupActive,
  setProductActive,
  setThreshold,
  setVariantActive,
  type VariantInput,
} from "@/server/modules/catalog/manage";
import { createOrder } from "./fixtures";
import { createAccount } from "./helpers";

// Phase III Section IX.C, manager catalogue test cases, against the Appendix F (Table 14) catalogue.
type Manager = { accountId: number; roleCode: "MANAGER" };
let manager: Manager;
const ids = { footwear: 0, accessories: 0, equipment: 0, running: 0, yoga: 0, basketball: 0 };
let shoe: number;

const form = (changes: Partial<ProductInput> = {}): ProductInput => ({
  name: "Basketball Pro Ball",
  categoryId: String(ids.equipment),
  sportId: String(ids.basketball),
  price: "35",
  brand: "",
  gender: "",
  description: "",
  imageUrl: "",
  lowStockThreshold: "",
  isActive: true,
  ...changes,
});

const variant = (changes: Partial<VariantInput> = {}): VariantInput => ({
  sku: "",
  size: "",
  color: "Black",
  stockQuantity: "0",
  isActive: true,
  ...changes,
});

async function addGroup(kind: "category" | "sport", name: string) {
  const result = await saveGroup(manager, kind, null, name);
  expect(result.ok).toBe(true);
  const rows = await listGroups(kind);
  return rows.find((row) => row.name === name)!.id;
}

beforeAll(async () => {
  const account = await createAccount({ role: "MANAGER", fullName: "Maya Haddad" });
  manager = { accountId: account.accountId, roleCode: "MANAGER" };

  ids.footwear = await addGroup("category", "Footwear");
  ids.accessories = await addGroup("category", "Accessories");
  ids.equipment = await addGroup("category", "Equipment");
  ids.running = await addGroup("sport", "Running");
  ids.yoga = await addGroup("sport", "Yoga");
  ids.basketball = await addGroup("sport", "Basketball");

  const created = await saveProduct(
    manager,
    null,
    form({ name: "Running Shoe X1", categoryId: String(ids.footwear), sportId: String(ids.running), price: "60" }),
  );
  if (!created.ok) throw new Error("could not create Running Shoe X1");
  shoe = created.productId;
  for (const [size, quantity] of [
    ["40", 6],
    ["41", 5],
    ["42", 4],
    ["43", 0],
    ["44", 12],
  ] as const) {
    await saveVariant(
      manager,
      shoe,
      null,
      variant({ sku: `RS-X1-${size}-BLK`, size, stockQuantity: String(quantity) }),
    );
  }
});

const marks = async (productId: number) => {
  const item = (await getManagedProduct(productId))!;
  // Black only: TC-MGR-06-01 adds a white size 42 to the same shoe.
  const black = item.variants.filter((v) => v.color !== "White");
  return Object.fromEntries(black.map((v) => [v.size, stockMark(v.stockQuantity, item.lowStockThreshold)]));
};

describe("FR-MGR-02 add a product", () => {
  it("TC-MGR-02-01 adds a product with its name, category, sport and price", async () => {
    const result = await saveProduct(manager, null, form());
    expect(result.ok).toBe(true);

    const [row] = (await listManagedProducts({ search: "Basketball Pro Ball" })).filter(
      (p) => p.name === "Basketball Pro Ball",
    );
    expect(row).toMatchObject({ category: "Equipment", sport: "Basketball", price: "35.00", isActive: true });
  });

  it("TC-MGR-02-02 refuses an empty name, category or price, and a price that is not valid", async () => {
    const cases: [Partial<ProductInput>, string, RegExp][] = [
      [{ name: "" }, "name", /name/],
      [{ categoryId: "" }, "categoryId", /category/],
      [{ price: "" }, "price", /Enter the price/],
      [{ price: "abc" }, "price", /valid price/],
      [{ price: "-5" }, "price", /valid price/],
    ];
    for (const [changes, fieldName, message] of cases) {
      const result = await saveProduct(manager, null, form({ name: "Refused Ball", ...changes }));
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.fieldErrors?.[fieldName]).toMatch(message);
    }
    expect(await db.select().from(product).where(eq(product.name, "Refused Ball"))).toHaveLength(0);
  });

  it("refuses an inactive category", async () => {
    const closed = await addGroup("category", "Closed shelf");
    await setGroupActive(manager, "category", closed, false);
    const result = await saveProduct(manager, null, form({ categoryId: String(closed) }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.fieldErrors?.categoryId).toMatch(/inactive/);
  });
});

describe("FR-MGR-03 edit a product", () => {
  it("TC-MGR-03-01 changes the description, image, price, category, sport, threshold and status", async () => {
    const edits = form({
      name: "Running Shoe X1",
      categoryId: String(ids.accessories),
      sportId: String(ids.yoga),
      price: "55",
      description: "Light running shoe",
      imageUrl: "images/rs-x1.jpg",
      lowStockThreshold: "4",
    });
    expect((await saveProduct(manager, shoe, edits)).ok).toBe(true);

    const item = (await getManagedProduct(shoe))!;
    expect(item).toMatchObject({
      price: "55.00",
      description: "Light running shoe",
      imageUrl: "images/rs-x1.jpg",
      categoryId: ids.accessories,
      sportId: ids.yoga,
      lowStockThreshold: 4,
    });
    expect((await getProduct(shoe))?.price).toBe("55.00");
    expect((await marks(shoe))["41"]).toBe("IN");

    const empty = await saveProduct(manager, shoe, { ...edits, price: "" });
    expect(empty.ok).toBe(false);

    // Back to Table 14 for the next test cases.
    await saveProduct(
      manager,
      shoe,
      form({
        name: "Running Shoe X1",
        categoryId: String(ids.footwear),
        sportId: String(ids.running),
        price: "60",
        lowStockThreshold: "5",
      }),
    );
  });

  it("writes the price change to the audit log with the manager's name", async () => {
    await saveProduct(
      manager,
      shoe,
      form({
        name: "Running Shoe X1",
        categoryId: String(ids.footwear),
        sportId: String(ids.running),
        price: "62",
        lowStockThreshold: "5",
      }),
    );
    const [entry] = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.eventType, "PRICE_CHANGED"), eq(auditLog.entityId, String(shoe))))
      .orderBy(desc(auditLog.logId));
    expect(entry.accountId).toBe(manager.accountId);
    expect(entry.oldValue).toEqual({ price: 60 });
    expect(entry.newValue).toEqual({ price: 62 });
    await saveProduct(
      manager,
      shoe,
      form({
        name: "Running Shoe X1",
        categoryId: String(ids.footwear),
        sportId: String(ids.running),
        price: "60",
        lowStockThreshold: "5",
      }),
    );
  });
});

describe("FR-MGR-04 deactivate rather than delete", () => {
  it("TC-MGR-04-01 refuses to delete an ordered product, deactivates it and keeps the order", async () => {
    const mat = await saveProduct(
      manager,
      null,
      form({ name: "Yoga Mat", categoryId: String(ids.equipment), sportId: String(ids.yoga), price: "40" }),
    );
    if (!mat.ok) throw new Error("no mat");
    const added = await saveVariant(
      manager,
      mat.productId,
      null,
      variant({ sku: "YM-OS-PUR", size: "One size", color: "Purple", stockQuantity: "20" }),
    );
    if (!added.ok) throw new Error("no variant");

    const shopper = await createAccount();
    const order = await createOrder(shopper.accountId, "DELIVERED");
    await db
      .insert(orderItem)
      .values({ orderId: order.orderId, variantId: added.variantId, quantity: 1, unitPrice: "40.00" });

    const refused = await deleteProduct(manager, mat.productId);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error).toMatch(/Deactivate/);

    expect((await setProductActive(manager, mat.productId, false)).ok).toBe(true);
    expect((await getManagedProduct(mat.productId))?.isActive).toBe(false);
    expect(await getProduct(mat.productId)).toBeNull();
    expect(await db.select().from(orderItem).where(eq(orderItem.orderId, order.orderId))).toHaveLength(1);

    await setProductActive(manager, mat.productId, true);
  });

  it("deletes a product that was never ordered", async () => {
    const spare = await saveProduct(manager, null, form({ name: "Never Ordered" }));
    if (!spare.ok) throw new Error("no product");
    const result = await deleteProduct(manager, spare.productId);
    expect(result.ok).toBe(true);
    expect(await getManagedProduct(spare.productId)).toBeNull();
  });
});

describe("FR-MGR-05 and FR-MGR-06 sizes and colours", () => {
  it("TC-MGR-05-01 adds a variant, changes its quantity and deactivates it", async () => {
    const added = await saveVariant(
      manager,
      shoe,
      null,
      variant({ sku: "rs-x1-45-blk", size: "45", stockQuantity: "8" }),
    );
    expect(added.ok).toBe(true);
    if (!added.ok) return;

    const [row] = await db.select().from(productVariant).where(eq(productVariant.variantId, added.variantId));
    expect(row).toMatchObject({ sku: "RS-X1-45-BLK", stockQuantity: 8, isActive: true });

    await saveVariant(
      manager,
      shoe,
      added.variantId,
      variant({ sku: "RS-X1-45-BLK", size: "45", stockQuantity: "10" }),
    );
    await setVariantActive(manager, shoe, added.variantId, false);

    const [after] = await db.select().from(productVariant).where(eq(productVariant.variantId, added.variantId));
    expect(after).toMatchObject({ stockQuantity: 10, isActive: false });
    expect((await getProduct(shoe))?.sizes).not.toContain("45");
  });

  it("TC-MGR-06-01 refuses a duplicate SKU and a duplicate size and colour, and accepts a new colour", async () => {
    const sameSku = await saveVariant(manager, shoe, null, variant({ sku: "RS-X1-42-BLK", size: "46" }));
    expect(sameSku.ok).toBe(false);
    if (!sameSku.ok) expect(sameSku.fieldErrors?.sku).toMatch(/already exists/);

    const sameCombo = await saveVariant(
      manager,
      shoe,
      null,
      variant({ sku: "RS-X1-42-BLK-2", size: "42", color: "black" }),
    );
    expect(sameCombo.ok).toBe(false);
    if (!sameCombo.ok) expect(sameCombo.fieldErrors?.size).toMatch(/already has this size/);

    const white = await saveVariant(manager, shoe, null, variant({ sku: "RS-X1-42-WHT", size: "42", color: "White" }));
    expect(white.ok).toBe(true);
  });

  it("refuses a negative or broken quantity", async () => {
    for (const stockQuantity of ["-1", "2.5", "ten", ""]) {
      const result = await saveVariant(
        manager,
        shoe,
        null,
        variant({ sku: "RS-X1-47-BLK", size: "47", stockQuantity }),
      );
      expect(result.ok).toBe(false);
    }
  });

  it("closes the variant's open low-stock alert when the manager changes its stock", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    const [size42] = await db
      .select()
      .from(productVariant)
      .where(and(eq(productVariant.productId, shoe), eq(productVariant.sku, "RS-X1-42-BLK")));
    await db.insert(stockAlert).values({ variantId: size42.variantId, sentBy: employee.accountId, quantityAtSend: 4 });

    await saveVariant(
      manager,
      shoe,
      size42.variantId,
      variant({ sku: "RS-X1-42-BLK", size: "42", stockQuantity: "20" }),
    );
    const [alert] = await db.select().from(stockAlert).where(eq(stockAlert.variantId, size42.variantId));
    expect(alert.closedBy).toBe(manager.accountId);

    await withActor(manager, (tx) =>
      tx.update(productVariant).set({ stockQuantity: 4 }).where(eq(productVariant.variantId, size42.variantId)),
    );
  });
});

describe("FR-MGR-09 and FR-MGR-10 the low-stock threshold", () => {
  it("TC-MGR-09-01 gives a new product five units, and marks 0, 1 to 5 and 6 correctly", async () => {
    const cap = await saveProduct(
      manager,
      null,
      form({ name: "Tennis Cap", categoryId: String(ids.accessories), sportId: String(ids.basketball), price: "15" }),
    );
    if (!cap.ok) throw new Error("no cap");
    expect((await getManagedProduct(cap.productId))?.lowStockThreshold).toBe(5);

    const added = await saveVariant(
      manager,
      cap.productId,
      null,
      variant({ sku: "TC-OS-BLU", size: "One size", color: "Blue" }),
    );
    if (!added.ok) throw new Error("no variant");
    const expected: [string, string][] = [
      ["0", "OUT"],
      ["5", "LOW"],
      ["1", "LOW"],
      ["6", "IN"],
    ];
    for (const [quantity, mark] of expected) {
      await saveVariant(
        manager,
        cap.productId,
        added.variantId,
        variant({ sku: "TC-OS-BLU", size: "One size", color: "Blue", stockQuantity: quantity }),
      );
      expect((await marks(cap.productId))["One size"]).toBe(mark);
    }
  });

  it("TC-MGR-10-01 changes the marks of every size when the threshold changes", async () => {
    expect((await setThreshold(manager, shoe, "3")).ok).toBe(true);
    expect(await marks(shoe)).toMatchObject({ "41": "IN", "42": "IN", "43": "OUT" });

    await setThreshold(manager, shoe, "0");
    const zero = await marks(shoe);
    expect(Object.values(zero)).not.toContain("LOW");
    expect(zero["43"]).toBe("OUT");

    await setThreshold(manager, shoe, "5");
    expect(await marks(shoe)).toMatchObject({ "41": "LOW", "42": "LOW" });
  });

  it("TC-MGR-10-02 refuses a negative, decimal or written threshold", async () => {
    for (const value of ["-1", "2.5", "five"]) {
      const result = await setThreshold(manager, shoe, value);
      expect(result.ok).toBe(false);
    }
    expect((await getManagedProduct(shoe))?.lowStockThreshold).toBe(5);
  });

  it("records the threshold change in the audit log", async () => {
    await setThreshold(manager, shoe, "6");
    await setThreshold(manager, shoe, "5");
    const entries = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.eventType, "THRESHOLD_CHANGED"), eq(auditLog.entityId, String(shoe))));
    expect(entries.length).toBeGreaterThanOrEqual(2);
    expect(entries.every((e) => e.accountId === manager.accountId)).toBe(true);
  });
});

describe("the manager's product list", () => {
  it("counts low-stock and out-of-stock sizes, leaving inactive ones out", async () => {
    const [row] = (await listManagedProducts({ search: "Running Shoe X1" })).filter((p) => p.productId === shoe);
    // Sizes 41 (5) and 42 (4) are low, 43 is out, the inactive size 45 is not counted.
    expect(row.lowStock).toBe(2);
    expect(row.outOfStock).toBeGreaterThanOrEqual(1);
  });

  it("filters by status", async () => {
    const hidden = await saveProduct(manager, null, form({ name: "Hidden Ball", isActive: false }));
    if (!hidden.ok) throw new Error("no product");
    const inactive = await listManagedProducts({ status: "inactive" });
    expect(inactive.map((p) => p.name)).toContain("Hidden Ball");
    expect(inactive.every((p) => !p.isActive)).toBe(true);
  });
});

describe("FR-MGR-24 and FR-MGR-25 categories and sports", () => {
  it("TC-MGR-24-01 creates, renames and deactivates a category, and refuses an empty name", async () => {
    const bags = await addGroup("category", "Bags");
    expect((await saveGroup(manager, "category", bags, "Sports Bags")).ok).toBe(true);
    await setGroupActive(manager, "category", bags, false);

    const [row] = await db.select().from(category).where(eq(category.categoryId, bags));
    expect(row).toMatchObject({ name: "Sports Bags", isActive: false });
    expect((await activeGroups()).categories.map((c) => c.name)).not.toContain("Sports Bags");

    const empty = await saveGroup(manager, "category", null, "  ");
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.fieldErrors?.name).toMatch(/Enter a name/);
  });

  it("TC-MGR-25-01 creates, renames and deactivates a sport, and refuses an empty name", async () => {
    const tennis = await addGroup("sport", "Tennis");
    expect((await saveGroup(manager, "sport", tennis, "Table Tennis")).ok).toBe(true);
    await setGroupActive(manager, "sport", tennis, false);

    const [row] = await db.select().from(sport).where(eq(sport.sportId, tennis));
    expect(row).toMatchObject({ name: "Table Tennis", isActive: false });
    expect((await activeGroups()).sports.map((s) => s.name)).not.toContain("Table Tennis");
    expect((await saveGroup(manager, "sport", null, "")).ok).toBe(false);
  });

  it("refuses a name that already exists, whatever its case", async () => {
    const result = await saveGroup(manager, "sport", null, "running");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.fieldErrors?.name).toMatch(/already exists/);
  });
});

describe("FR-MGR-03 threshold on the product form", () => {
  it("keeps the threshold when the edit form leaves it empty, and refuses a broken one", async () => {
    const base = form({
      name: "Running Shoe X1",
      categoryId: String(ids.footwear),
      sportId: String(ids.running),
      price: "60",
    });
    expect((await saveProduct(manager, shoe, { ...base, lowStockThreshold: "" })).ok).toBe(true);
    expect((await getManagedProduct(shoe))?.lowStockThreshold).toBe(5);

    const broken = await saveProduct(manager, shoe, { ...base, lowStockThreshold: "-1" });
    expect(broken.ok).toBe(false);
    if (!broken.ok) expect(broken.fieldErrors?.lowStockThreshold).toMatch(/whole number/);
  });
});
