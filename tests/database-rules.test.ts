import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { account, customerOrder, productVariant } from "@/server/db/schema";
import { createAccount } from "./helpers";
import { createOrder, createProduct } from "./fixtures";

describe("Appendix B rules enforced by the database", () => {
  it("TC-SYS-09-02 never lets stock fall below zero", async () => {
    const item = await createProduct({ stock: 1 });
    await expect(
      db
        .update(productVariant)
        .set({ stockQuantity: sql`${productVariant.stockQuantity} - 2` })
        .where(eq(productVariant.variantId, item.variantId)),
    ).rejects.toThrow();
  });

  it("does not let Delivered or Cancelled orders change", async () => {
    const person = await createAccount();
    for (const status of ["DELIVERED", "CANCELLED"] as const) {
      const order = await createOrder(person.accountId, status);
      await expect(
        db.update(customerOrder).set({ statusCode: "PENDING" }).where(eq(customerOrder.orderId, order.orderId)),
      ).rejects.toThrow();
    }
  });

  it("allows one account per email address and stores emails in lower case", async () => {
    const person = await createAccount();
    await expect(createAccount({ email: person.email })).rejects.toThrow();
    await expect(
      db
        .insert(account)
        .values({ roleCode: "CUSTOMER", fullName: "Caps", email: "Caps@Test.Solace", passwordHash: "!" }),
    ).rejects.toThrow();
  });

  it("allows one variant per product, size and colour", async () => {
    const item = await createProduct();
    await expect(
      db
        .insert(productVariant)
        .values({ productId: item.productId, sku: `${item.variantId}-dup`, size: "M", color: "Black" }),
    ).rejects.toThrow();
  });

  it("keeps row level security on for every table (IF-3)", async () => {
    const rows = await db.execute<{ tablename: string }>(
      sql`select tablename from pg_tables where schemaname = 'public' and not rowsecurity`,
    );
    const list = Array.isArray(rows) ? rows : (rows as { rows: unknown[] }).rows;
    expect(list).toHaveLength(0);
  });
});
