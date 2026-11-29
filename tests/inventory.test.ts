import { eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { adjustStockAction, sendLowStockAlertAction } from "@/app/office/stock/actions";
import StockPage from "@/app/office/stock/page";
import { startSession } from "@/server/auth/sessions";
import { db } from "@/server/db";
import { product, productVariant, staffPermission, stockAlert } from "@/server/db/schema";
import { adjustStock } from "@/server/modules/inventory/mutations";
import { listStock } from "@/server/modules/inventory/queries";
import { createProduct } from "./fixtures";
import { auditFor, createAccount, meta } from "./helpers";

const request = vi.hoisted(() => ({ token: "" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: request.token }) }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  forbidden: () => {
    throw new Error("Forbidden");
  },
}));

async function signIn(accountId: number) {
  request.token = await startSession(accountId, meta);
}

function submit(variantId: number, expectedStock: number, type: string, quantity: string) {
  const form = new FormData();
  form.set("type", type);
  form.set("quantity", quantity);
  return adjustStockAction({ variantId, expectedStock }, {}, form);
}

async function readStock(variantId: number) {
  const [variant] = await db.select().from(productVariant).where(eq(productVariant.variantId, variantId));
  return variant.stockQuantity;
}

function renderStock(q: string, status?: string) {
  return StockPage({ params: Promise.resolve({}), searchParams: Promise.resolve({ q, status }) }).then(
    renderToStaticMarkup,
  );
}

describe("Staff inventory", () => {
  beforeEach(() => {
    request.token = "";
  });

  it("lists separate variants, supports literal name and SKU search, and combines stock and catalog filters", async () => {
    const item = await createProduct({ stock: 0 });
    const [catalog] = await db
      .update(product)
      .set({ name: "Court Shoe _%" })
      .where(eq(product.productId, item.productId))
      .returning();
    const [atThreshold, aboveThreshold] = await db
      .insert(productVariant)
      .values([
        { productId: item.productId, sku: "COURT-41", size: "41", color: "Blue", stockQuantity: 5 },
        { productId: item.productId, sku: "COURT-42", size: "42", color: "Red", stockQuantity: 6 },
      ])
      .returning();
    const other = await createProduct({ stock: 5 });
    await db.update(product).set({ name: "Court Shoe AB" }).where(eq(product.productId, other.productId));

    const rows = (await listStock({ q: "court shoe _%" })).rows;
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ variantId: item.variantId, quantity: 0, status: "out", size: "M", colour: "Black" }),
        expect.objectContaining({
          variantId: atThreshold.variantId,
          quantity: 5,
          status: "low",
          size: "41",
          colour: "Blue",
        }),
        expect.objectContaining({ variantId: aboveThreshold.variantId, quantity: 6, status: "in-stock" }),
      ]),
    );
    expect(rows).toHaveLength(3);
    expect((await listStock({ q: "court-42" })).rows.map(({ variantId }) => variantId)).toEqual([
      aboveThreshold.variantId,
    ]);
    expect(
      (await listStock({ status: "out", category: catalog.categoryId })).rows.map(({ variantId }) => variantId),
    ).toEqual([item.variantId]);
    expect(
      (await listStock({ q: "court", status: "low", sport: catalog.sportId })).rows.map(({ variantId }) => variantId),
    ).toEqual([atThreshold.variantId]);
    expect(
      (await listStock({ q: "court", status: "out", sport: catalog.sportId, category: catalog.categoryId + 1 })).rows,
    ).toEqual([]);
  });

  it("paginates variants in a stable order and keeps the active filters in page links", async () => {
    const manager = await createAccount({ role: "MANAGER" });
    const item = await createProduct({ stock: 6 });
    await db.update(product).set({ name: "Many Sizes" }).where(eq(product.productId, item.productId));
    await db.insert(productVariant).values(
      Array.from({ length: 41 }, (_, index) => ({
        productId: item.productId,
        sku: `PAGE-${String(index).padStart(2, "0")}`,
        size: String(index),
        color: "Black",
      })),
    );

    const filters = { q: "Many Sizes", status: "out" } as const;
    const first = await listStock(filters);
    expect(first.rows).toHaveLength(40);
    expect(first.rows[39].sku).toBe("PAGE-39");
    expect(first.pages).toBe(2);
    const second = await listStock({ ...filters, page: 2 });
    expect(second.rows.map((row) => row.sku)).toEqual(["PAGE-40"]);

    await signIn(manager.accountId);
    const html = await renderStock(filters.q, filters.status);
    expect(html).toContain("/office/stock?page=2&amp;q=Many+Sizes&amp;status=out");
  });

  it("allows a manager to increase stock, attributes the audit entry, and closes the alert", async () => {
    const manager = await createAccount({ role: "MANAGER" });
    const employee = await createAccount({ role: "EMPLOYEE" });
    const item = await createProduct({ stock: 1 });
    await db.insert(stockAlert).values({ variantId: item.variantId, sentBy: employee.accountId, quantityAtSend: 1 });
    await signIn(manager.accountId);

    expect(await renderStock(item.name)).toContain("Adjust stock");
    expect(await submit(item.variantId, 1, "increase", "6")).toHaveProperty("notice");
    expect(await readStock(item.variantId)).toBe(7);
    expect(await auditFor(manager.accountId, "STOCK_CHANGED")).toMatchObject([
      { entityId: String(item.variantId), oldValue: { stock: 1 }, newValue: { stock: 7 } },
    ]);
    expect(await db.select().from(stockAlert).where(eq(stockAlert.variantId, item.variantId))).toMatchObject([
      { closedBy: manager.accountId, closedAt: expect.any(Date) },
    ]);
  });

  it("allows a granted employee to decrease stock and leaves the alert open", async () => {
    const manager = await createAccount({ role: "MANAGER" });
    const employee = await createAccount({ role: "EMPLOYEE" });
    const item = await createProduct({ stock: 4 });
    await db
      .insert(staffPermission)
      .values({ staffId: employee.accountId, grantedBy: manager.accountId, permissionCode: "ADJUST_STOCK" });
    await db.insert(stockAlert).values({ variantId: item.variantId, sentBy: employee.accountId, quantityAtSend: 4 });
    await signIn(employee.accountId);

    expect(await renderStock(item.name)).toContain("Adjust stock");
    expect(await submit(item.variantId, 4, "decrease", "4")).toHaveProperty("notice");
    expect(await readStock(item.variantId)).toBe(0);
    expect(await auditFor(employee.accountId, "STOCK_CHANGED")).toMatchObject([
      { entityId: String(item.variantId), oldValue: { stock: 4 }, newValue: { stock: 0 } },
    ]);
    expect(await db.select().from(stockAlert).where(eq(stockAlert.variantId, item.variantId))).toMatchObject([
      { closedAt: null, closedBy: null },
    ]);
  });

  it("lets an ungranted employee view stock but denies a direct adjustment submission", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    const item = await createProduct({ stock: 5 });
    await signIn(employee.accountId);

    const html = await renderStock(item.name);
    expect(html).toContain(item.name);
    expect(html).not.toContain("Adjust stock");
    await expect(submit(item.variantId, 5, "increase", "1")).rejects.toThrow("Forbidden");
    expect(await readStock(item.variantId)).toBe(5);
    expect(await auditFor(employee.accountId, "ACCESS_DENIED")).toMatchObject([{ details: "ADJUST_STOCK" }]);
  });

  it("rejects invalid quantities and prevents negative or overflowing results", async () => {
    const manager = await createAccount({ role: "MANAGER" });
    const item = await createProduct({ stock: 2 });
    await signIn(manager.accountId);

    for (const quantity of ["", "0", "-1", "1.5", "1e2", "2147483648"]) {
      expect(await submit(item.variantId, 2, "increase", quantity)).toHaveProperty("fieldErrors.quantity");
    }
    expect(await submit(item.variantId, 2, "other", "1")).toHaveProperty("fieldErrors.type");
    expect(await submit(item.variantId, 2, "decrease", "3")).toHaveProperty("fieldErrors.quantity");
    expect(await submit(item.variantId, 2, "increase", "2147483647")).toHaveProperty("fieldErrors.quantity");
    expect(await readStock(item.variantId)).toBe(2);
    expect(await auditFor(manager.accountId, "STOCK_CHANGED")).toHaveLength(0);
  });

  it("rejects a competing adjustment based on a stale quantity", async () => {
    const manager = await createAccount({ role: "MANAGER" });
    const { variantId } = await createProduct({ stock: 4 });
    const reference = { variantId, expectedStock: 4 };
    const results = await Promise.all([
      adjustStock(manager, reference, "increase", 2),
      adjustStock(manager, reference, "increase", 2),
    ]);
    expect(results.filter((result) => result.notice)).toHaveLength(1);
    expect(results.find((result) => result.error)?.error).toContain("Stock changed");
    expect(await readStock(variantId)).toBe(6);
    expect(await auditFor(manager.accountId, "STOCK_CHANGED")).toHaveLength(1);
  });

  it("lets an employee without an adjustment grant send alerts and shows the open state", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    const empty = await createProduct({ stock: 0 });
    const low = await createProduct({ stock: 5 });
    const replenished = await createProduct({ stock: 6 });
    await signIn(employee.accountId);

    const before = await renderStock(low.name);
    expect(before).toContain("Send alert");
    expect(before).not.toContain("Adjust stock");
    expect(await renderStock(replenished.name)).not.toContain("Send alert");

    expect(await sendLowStockAlertAction(empty.variantId)).toHaveProperty("notice");
    expect(await sendLowStockAlertAction(low.variantId)).toHaveProperty("notice");
    expect(
      await db.select().from(stockAlert).where(eq(stockAlert.sentBy, employee.accountId)).orderBy(stockAlert.alertId),
    ).toMatchObject([
      { variantId: empty.variantId, quantityAtSend: 0, closedAt: null },
      { variantId: low.variantId, quantityAtSend: 5, closedAt: null },
    ]);
    const after = await renderStock(low.name);
    expect(after).toContain("Alert already open");
    expect(after).not.toContain("Send alert");
    expect(await sendLowStockAlertAction(low.variantId)).toEqual({
      error: "An open alert already exists for this variant.",
    });
    expect(await sendLowStockAlertAction(replenished.variantId)).toEqual({
      error: "This variant is no longer low or out of stock.",
    });
    expect(await sendLowStockAlertAction(2_147_483_647)).toEqual({ error: "Variant not found." });
    expect(await sendLowStockAlertAction(0)).toEqual({ error: "Invalid stock variant." });
  });

  it("hides sending from managers and rejects manager and customer action requests", async () => {
    const manager = await createAccount({ role: "MANAGER" });
    const customer = await createAccount();
    const item = await createProduct({ stock: 1 });
    await signIn(manager.accountId);
    const html = await renderStock(item.name);
    expect(html).toContain("Adjust stock");
    expect(html).not.toContain("Send alert");
    expect(await sendLowStockAlertAction(item.variantId)).toEqual({
      error: "Only employees can send low-stock alerts.",
    });

    await signIn(customer.accountId);
    await expect(sendLowStockAlertAction(item.variantId)).rejects.toThrow("Forbidden");
    expect(await db.select().from(stockAlert).where(eq(stockAlert.variantId, item.variantId))).toHaveLength(0);
  });
});
