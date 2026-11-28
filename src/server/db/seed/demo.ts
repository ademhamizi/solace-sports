import { and, eq, inArray } from "drizzle-orm";
import { db, withActor } from "@/server/db";
import * as t from "@/server/db/schema";
import { categories, gearRules, orders, people, products, sports } from "./demo-data";
import { addCatalog, addCustomer, addOrder, addProduct, addStaff, line, type ProductRow } from "./loaders";

const daysAgo = (days: number, hour = 10) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, (days * 17) % 60, 0, 0);
  return date;
};

/** A lively store for development and the presentation: three roles, a catalogue, orders and some history. */
export async function seedDemo() {
  const managerId = await addStaff("MANAGER", people.manager);
  const [rana, omar] = [
    await addStaff("EMPLOYEE", people.employees[0], managerId),
    await addStaff("EMPLOYEE", people.employees[1], managerId),
  ];
  const customerIds: number[] = [];
  for (const person of people.customers) customerIds.push(await addCustomer(person));

  const catalog = await addCatalog(categories, sports);
  const byName = new Map<string, ProductRow>();
  for (const [i, item] of products.entries()) {
    byName.set(item.name, await addProduct(item, catalog, `SS-${String(i + 1).padStart(3, "0")}`));
  }

  for (const rule of gearRules) {
    const [created] = await db
      .insert(t.recommendationRule)
      .values({
        sportId: catalog.sportId(rule.sport),
        experienceLevel: rule.level,
        budgetMin: rule.budget[0],
        budgetMax: rule.budget[1],
      })
      .returning({ ruleId: t.recommendationRule.ruleId });
    const ids = await db
      .select({ productId: t.product.productId })
      .from(t.product)
      .where(inArray(t.product.name, [...rule.products]));
    await db.insert(t.ruleProduct).values(ids.map((p) => ({ ruleId: created.ruleId, ...p })));
  }

  for (const [n, order] of orders.entries()) {
    const person = people.customers[order.customer];
    await addOrder({
      orderNumber: `SOL-26${1001 + n}`,
      customerId: customerIds[order.customer],
      status: order.status,
      placedAt: daysAgo(order.days, 9 + n),
      method: order.method,
      delivery: { ...person.addresses[0], phone: person.phone },
      lines: order.lines.map(([name, size, quantity]) => line(byName.get(name)!, size, quantity)),
      handledBy: omar,
    });
  }

  await seedHistory(managerId, rana, omar);
  await seedStaffChanges(managerId, rana, omar, byName);
}

/** A week of sign-in history, so the audit log has something to show on day one. */
async function seedHistory(managerId: number, rana: number, omar: number) {
  const ip = "10.0.0.";
  const rows: (typeof t.auditLog.$inferInsert)[] = [];

  for (let day = 6; day >= 1; day--) {
    rows.push({ eventType: "LOGIN", accountId: managerId, ipAddress: `${ip}12`, createdAt: daysAgo(day, 8) });
    rows.push({ eventType: "LOGIN", accountId: rana, ipAddress: `${ip}21`, createdAt: daysAgo(day, 9) });
    if (day % 2 === 0)
      rows.push({ eventType: "LOGIN", accountId: omar, ipAddress: `${ip}34`, createdAt: daysAgo(day, 9) });
  }

  rows.push(
    {
      eventType: "LOGIN_FAILED",
      accountId: omar,
      details: "omar@solace.test",
      ipAddress: `${ip}34`,
      createdAt: daysAgo(3, 9),
    },
    {
      eventType: "ACCESS_DENIED",
      accountId: omar,
      details: "VIEW_AUDIT_LOG",
      ipAddress: `${ip}34`,
      createdAt: daysAgo(3, 11),
    },
    { eventType: "PASSWORD_RESET_REQUESTED", accountId: omar, ipAddress: `${ip}34`, createdAt: daysAgo(2, 9) },
    { eventType: "PASSWORD_RESET", accountId: omar, ipAddress: `${ip}34`, createdAt: daysAgo(2, 9) },
  );
  for (let attempt = 0; attempt < 5; attempt++) {
    rows.push({
      eventType: "LOGIN_FAILED",
      details: "admin@solace.test",
      ipAddress: "185.220.101.7",
      createdAt: daysAgo(1, 3),
    });
  }
  rows.push({
    eventType: "LOCKOUT",
    details: "admin@solace.test",
    ipAddress: "185.220.101.7",
    createdAt: daysAgo(1, 3),
  });

  await db.insert(t.auditLog).values(rows);
}

/** Staff changes made the way the app makes them, so the triggers write their audit entries and close alerts. */
async function seedStaffChanges(managerId: number, rana: number, omar: number, byName: Map<string, ProductRow>) {
  const manager = { accountId: managerId, roleCode: "MANAGER" } as const;
  const asRana = { accountId: rana, roleCode: "EMPLOYEE" } as const;
  const variant = (name: string, size: string) => byName.get(name)!.variants.find((v) => v.size === size)!;

  await withActor(manager, (tx) =>
    tx.insert(t.staffPermission).values({ staffId: rana, permissionCode: "ADJUST_STOCK", grantedBy: managerId }),
  );

  const jersey = variant("Club Training Jersey", "XL");
  await withActor(asRana, (tx) =>
    tx.update(t.productVariant).set({ stockQuantity: 10 }).where(eq(t.productVariant.variantId, jersey.variantId)),
  );

  // Rana flags two low variants. The manager restocks the shin guards, which closes that alert.
  const guards = variant("Shin Guards Lite", "M");
  const boots = variant("Strike Pro FG Boots", "44");
  await db.insert(t.stockAlert).values([
    { variantId: guards.variantId, sentBy: rana, quantityAtSend: guards.stockQuantity, sentAt: daysAgo(2, 14) },
    { variantId: boots.variantId, sentBy: rana, quantityAtSend: boots.stockQuantity, sentAt: daysAgo(1, 15) },
  ]);
  await withActor(manager, (tx) =>
    tx.update(t.productVariant).set({ stockQuantity: 14 }).where(eq(t.productVariant.variantId, guards.variantId)),
  );

  await withActor(manager, (tx) =>
    tx.update(t.product).set({ price: "129.00" }).where(eq(t.product.name, "Tempo Road Runner")),
  );
  await withActor(manager, (tx) =>
    tx.update(t.product).set({ lowStockThreshold: 5 }).where(eq(t.product.name, "Hex Dumbbell 10 kg")),
  );

  await withActor({ accountId: omar, roleCode: "EMPLOYEE" }, async (tx) => {
    const [order] = await tx
      .update(t.customerOrder)
      .set({ statusCode: "PROCESSING", updatedAt: new Date() })
      .where(and(eq(t.customerOrder.orderNumber, "SOL-261004"), eq(t.customerOrder.statusCode, "PENDING")))
      .returning({ orderId: t.customerOrder.orderId });
    await tx.insert(t.orderStatusHistory).values({ orderId: order.orderId, statusCode: "PROCESSING", changedBy: omar });
  });
}
