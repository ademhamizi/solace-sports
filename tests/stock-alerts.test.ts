import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, withActor } from "@/server/db";
import { productVariant, stockAlert } from "@/server/db/schema";
import { sendLowStockAlert } from "@/server/modules/inventory/mutations";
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

  it("returns a friendly conflict for concurrent sends by different employees and allows another send after closure", async () => {
    const employees = await Promise.all([createAccount({ role: "EMPLOYEE" }), createAccount({ role: "EMPLOYEE" })]);
    const manager = await createAccount({ role: "MANAGER" });
    const item = await createProduct({ stock: 2 });
    const results = await Promise.all(employees.map((employee) => sendLowStockAlert(employee, item.variantId)));
    expect(results).toEqual(
      expect.arrayContaining([
        { notice: "Low-stock alert sent." },
        { error: "An open alert already exists for this variant." },
      ]),
    );

    const open = await db.select().from(stockAlert).where(eq(stockAlert.variantId, item.variantId));
    expect(open).toHaveLength(1);
    expect(employees.map((employee) => employee.accountId)).toContain(open[0].sentBy);
    expect(open[0]).toMatchObject({ closedAt: null, quantityAtSend: 2 });

    await restock({ accountId: manager.accountId, roleCode: "MANAGER" }, item.variantId, 3);
    expect(await sendLowStockAlert(employees[1], item.variantId)).toHaveProperty("notice");
    const history = await db
      .select()
      .from(stockAlert)
      .where(eq(stockAlert.variantId, item.variantId))
      .orderBy(stockAlert.alertId);
    expect(history).toMatchObject([
      { closedBy: manager.accountId, closedAt: expect.any(Date), quantityAtSend: 2 },
      { closedAt: null, sentBy: employees[1].accountId, quantityAtSend: 3 },
    ]);
  });

  it("propagates database failures unrelated to the open-alert index", async () => {
    const item = await createProduct({ stock: 2 });
    const missingEmployee = { accountId: 2_147_483_647, roleCode: "EMPLOYEE" } as const;
    await expect(sendLowStockAlert(missingEmployee, item.variantId)).rejects.toThrow();
  });
});
