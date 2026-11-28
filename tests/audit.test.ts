import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, withActor } from "@/server/db";
import { auditLog, customerOrder, product, productVariant } from "@/server/db/schema";
import { recordAudit } from "@/server/modules/audit/record";
import { countByKind, searchAuditLog } from "@/server/modules/audit/search";
import { auditFor, createAccount } from "./helpers";
import { createOrder, createProduct } from "./fixtures";

describe("FR-SYS-08 audit trail of staff changes", () => {
  it("TC-SYS-08-02 records a staff price change with who made it and the old and new values", async () => {
    const manager = await createAccount({ role: "MANAGER" });
    const item = await createProduct({ price: "139.00" });

    await withActor({ accountId: manager.accountId, roleCode: "MANAGER" }, (tx) =>
      tx.update(product).set({ price: "129.00" }).where(eq(product.productId, item.productId)),
    );

    const [entry] = await auditFor(manager.accountId, "PRICE_CHANGED");
    expect(entry).toMatchObject({
      entityType: "PRODUCT",
      entityId: String(item.productId),
      details: item.name,
      oldValue: { price: 139 },
      newValue: { price: 129 },
    });
  });

  it("records stock and order status changes made by staff", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    const customer = await createAccount();
    const item = await createProduct({ stock: 2 });
    const order = await createOrder(customer.accountId);
    const actor = { accountId: employee.accountId, roleCode: "EMPLOYEE" } as const;

    await withActor(actor, (tx) =>
      tx.update(productVariant).set({ stockQuantity: 14 }).where(eq(productVariant.variantId, item.variantId)),
    );
    await withActor(actor, (tx) =>
      tx.update(customerOrder).set({ statusCode: "PROCESSING" }).where(eq(customerOrder.orderId, order.orderId)),
    );

    const events = await auditFor(employee.accountId);
    expect(events.find((e) => e.eventType === "STOCK_CHANGED")).toMatchObject({
      oldValue: { stock: 2 },
      newValue: { stock: 14 },
    });
    expect(events.find((e) => e.eventType === "ORDER_STATUS_CHANGED")).toMatchObject({
      details: order.orderNumber,
      oldValue: { status: "PENDING" },
      newValue: { status: "PROCESSING" },
    });
  });

  it("leaves customer-driven changes such as checkout to the order history instead", async () => {
    const customer = await createAccount();
    const item = await createProduct({ stock: 5 });

    await withActor({ accountId: customer.accountId, roleCode: "CUSTOMER" }, (tx) =>
      tx.update(productVariant).set({ stockQuantity: 4 }).where(eq(productVariant.variantId, item.variantId)),
    );
    expect(await auditFor(customer.accountId)).toHaveLength(0);
  });

  it("still records a change made straight in the database, with no account attached", async () => {
    const item = await createProduct({ price: "10.00" });
    await db.update(product).set({ price: "1.00" }).where(eq(product.productId, item.productId));

    const [entry] = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityId, String(item.productId)));
    expect(entry).toMatchObject({ eventType: "PRICE_CHANGED", accountId: null });
  });

  it("TC-SYS-08-04 refuses to edit or delete entries, and refuses to empty the table", async () => {
    const person = await createAccount();
    await recordAudit({ event: "LOGIN", accountId: person.accountId });
    const [entry] = await auditFor(person.accountId);

    await expect(
      db.update(auditLog).set({ details: "tampered" }).where(eq(auditLog.logId, entry.logId)),
    ).rejects.toThrow();
    await expect(db.delete(auditLog).where(eq(auditLog.logId, entry.logId))).rejects.toThrow();
    await expect(db.execute(sql`truncate audit_log`)).rejects.toThrow();
    expect(await auditFor(person.accountId)).toHaveLength(1);
  });
});

describe("FR-MGR-23 searching the log", () => {
  it("TC-SYS-08-03 filters by kind, by text and by date", async () => {
    const manager = await createAccount({ role: "MANAGER", fullName: "Searchable Manager" });
    await recordAudit({ event: "LOGIN", accountId: manager.accountId });
    await recordAudit({ event: "ACCESS_DENIED", accountId: manager.accountId, details: "VIEW_AUDIT_LOG" });

    const alerts = await searchAuditLog({ kind: "alert", search: "searchable" });
    expect(alerts.rows.map((row) => row.event)).toEqual(["ACCESS_DENIED"]);
    expect(alerts.rows[0]).toMatchObject({ accountName: "Searchable Manager", accountRole: "MANAGER" });

    const both = await searchAuditLog({ search: "Searchable" });
    expect(both.total).toBe(2);

    const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    expect((await searchAuditLog({ search: "Searchable", from: tomorrow })).total).toBe(0);

    const kinds = await countByKind({ search: "Searchable" });
    expect(kinds).toEqual({ access: 1, alert: 1, permission: 0, change: 0 });
  });

  it("treats % and _ in the search box as plain text", async () => {
    expect((await searchAuditLog({ search: "%" })).total).toBe(0);
  });
});
