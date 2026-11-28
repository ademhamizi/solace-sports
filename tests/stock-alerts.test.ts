import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, withActor } from "@/server/db";
import { productVariant, stockAlert } from "@/server/db/schema";
import { createAccount } from "./helpers";
import { createProduct } from "./fixtures";

const restock = (actor: { accountId: number; roleCode: "EMPLOYEE" | "MANAGER" }, variantId: number, quantity: number) =>
  withActor(actor, (tx) =>
    tx.update(productVariant).set({ stockQuantity: quantity }).where(eq(productVariant.variantId, variantId)),
  );

describe("Low-stock alerts", () => {
  it("TC-EMP-30 keeps one open alert per size and colour", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    const item = await createProduct({ stock: 2 });

    await db.insert(stockAlert).values({ variantId: item.variantId, sentBy: employee.accountId, quantityAtSend: 2 });
    await expect(
      db.insert(stockAlert).values({ variantId: item.variantId, sentBy: employee.accountId, quantityAtSend: 2 }),
    ).rejects.toThrow();
  });

  it("FR-MGR-26 closes the alert when a manager updates that variant's stock", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    const manager = await createAccount({ role: "MANAGER" });
    const item = await createProduct({ stock: 1 });
    await db.insert(stockAlert).values({ variantId: item.variantId, sentBy: employee.accountId, quantityAtSend: 1 });

    await restock({ accountId: manager.accountId, roleCode: "MANAGER" }, item.variantId, 20);

    const [alert] = await db.select().from(stockAlert).where(eq(stockAlert.variantId, item.variantId));
    expect(alert.closedBy).toBe(manager.accountId);
    expect(alert.closedAt).not.toBeNull();

    await db.insert(stockAlert).values({ variantId: item.variantId, sentBy: employee.accountId, quantityAtSend: 20 });
    expect(await db.select().from(stockAlert).where(eq(stockAlert.variantId, item.variantId))).toHaveLength(2);
  });

  it("leaves the alert open when an employee changes the stock", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    const item = await createProduct({ stock: 3 });
    await db.insert(stockAlert).values({ variantId: item.variantId, sentBy: employee.accountId, quantityAtSend: 3 });

    await restock({ accountId: employee.accountId, roleCode: "EMPLOYEE" }, item.variantId, 2);

    const [alert] = await db.select().from(stockAlert).where(eq(stockAlert.variantId, item.variantId));
    expect(alert.closedAt).toBeNull();
  });

  it("only accepts alerts from staff accounts", async () => {
    const customer = await createAccount();
    const item = await createProduct();
    await expect(
      db.insert(stockAlert).values({ variantId: item.variantId, sentBy: customer.accountId, quantityAtSend: 1 }),
    ).rejects.toThrow();
  });
});
