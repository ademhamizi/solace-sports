import { and, eq, inArray, sql } from "drizzle-orm";
import { hashPassword } from "@/server/auth/password";
import { db, withActor } from "@/server/db";
import * as t from "@/server/db/schema";
import type { OrderStatusCode, RoleCode } from "@/server/db/schema";
import { categories, gearRules, people, products, sports } from "./data";

const daysAgo = (days: number, hour = 10) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, (days * 17) % 60, 0, 0);
  return date;
};

async function createAccount(role: RoleCode, person: { fullName: string; email: string; password: string }) {
  const [created] = await db
    .insert(t.account)
    .values({
      roleCode: role,
      fullName: person.fullName,
      email: person.email,
      passwordHash: await hashPassword(person.password),
    })
    .returning({ accountId: t.account.accountId });
  return created.accountId;
}

async function seedPeople() {
  const managerId = await createAccount("MANAGER", people.manager);
  await db.insert(t.staff).values({ staffId: managerId });

  const employeeIds: number[] = [];
  for (const employee of people.employees) {
    const id = await createAccount("EMPLOYEE", employee);
    await db.insert(t.staff).values({ staffId: id, createdBy: managerId });
    employeeIds.push(id);
  }

  const customerIds: number[] = [];
  for (const person of people.customers) {
    const id = await createAccount("CUSTOMER", person);
    await db.insert(t.customer).values({ customerId: id, phone: person.phone });
    await db.insert(t.address).values({ customerId: id, ...person.address, isDefault: true });
    customerIds.push(id);
  }

  return { managerId, employeeIds, customerIds };
}

async function seedCatalog() {
  const categoryRows = await db
    .insert(t.category)
    .values(categories.map((name) => ({ name })))
    .returning();
  const sportRows = await db
    .insert(t.sport)
    .values(sports.map((name) => ({ name })))
    .returning();
  const categoryId = (name: string) => categoryRows.find((row) => row.name === name)!.categoryId;
  const sportId = (name: string) => sportRows.find((row) => row.name === name)!.sportId;

  const variantsByProduct = new Map<string, { variantId: number; stock: number; price: string }[]>();

  for (const [index, item] of products.entries()) {
    const [created] = await db
      .insert(t.product)
      .values({
        name: item.name,
        description: item.description,
        price: item.price,
        lowStockThreshold: item.threshold ?? 5,
        categoryId: categoryId(item.category),
        sportId: sportId(item.sport),
      })
      .returning({ productId: t.product.productId });

    const variants = await db
      .insert(t.productVariant)
      .values(
        item.variants.map(([size, color, stock], v) => ({
          productId: created.productId,
          sku: `SS-${String(index + 1).padStart(3, "0")}-${String(v + 1).padStart(2, "0")}`,
          size,
          color,
          stockQuantity: stock,
        })),
      )
      .returning({ variantId: t.productVariant.variantId, stock: t.productVariant.stockQuantity });

    variantsByProduct.set(
      item.name,
      variants.map((v) => ({ ...v, price: item.price })),
    );
  }

  for (const rule of gearRules) {
    const [created] = await db
      .insert(t.recommendationRule)
      .values({
        sportId: sportId(rule.sport),
        experienceLevel: rule.level,
        budgetMin: rule.budget[0],
        budgetMax: rule.budget[1],
      })
      .returning({ ruleId: t.recommendationRule.ruleId });
    const productIds = await db
      .select({ productId: t.product.productId })
      .from(t.product)
      .where(inArray(t.product.name, [...rule.products]));
    await db.insert(t.ruleProduct).values(productIds.map((p) => ({ ruleId: created.ruleId, ...p })));
  }

  return variantsByProduct;
}

const orderPlans: {
  customer: number;
  status: OrderStatusCode;
  days: number;
  method: "COD" | "ONLINE_SIM";
  items: [string, number][];
}[] = [
  {
    customer: 0,
    status: "DELIVERED",
    days: 12,
    method: "ONLINE_SIM",
    items: [
      ["Tempo Road Runner", 1],
      ["Featherweight Run Tee", 2],
    ],
  },
  { customer: 0, status: "PROCESSING", days: 2, method: "COD", items: [["Grip Yoga Mat 6 mm", 1]] },
  {
    customer: 1,
    status: "SHIPPED",
    days: 4,
    method: "ONLINE_SIM",
    items: [
      ["Baseline 100 Racket", 1],
      ["Tour Tennis Balls", 3],
    ],
  },
  { customer: 1, status: "PENDING", days: 0, method: "COD", items: [["Match Ball Size 5", 1]] },
  { customer: 2, status: "CANCELLED", days: 6, method: "COD", items: [["Court Grip Mid", 1]] },
  {
    customer: 2,
    status: "PENDING",
    days: 1,
    method: "ONLINE_SIM",
    items: [
      ["Vibora Carbon Padel Racket", 1],
      ["Padel Balls", 2],
    ],
  },
];

const lifecycle: OrderStatusCode[] = ["PENDING", "PROCESSING", "SHIPPED", "DELIVERED"];

const statusPath = (status: OrderStatusCode): OrderStatusCode[] =>
  status === "CANCELLED" ? ["PENDING", "CANCELLED"] : lifecycle.slice(0, lifecycle.indexOf(status) + 1);

async function seedOrders(customerIds: number[], staffId: number, variants: Awaited<ReturnType<typeof seedCatalog>>) {
  for (const [n, plan] of orderPlans.entries()) {
    const person = people.customers[plan.customer];
    const lines = plan.items.map(([name, quantity]) => {
      const variant = variants.get(name)!.find((v) => v.stock > 0)!;
      return { variantId: variant.variantId, quantity, unitPrice: variant.price };
    });
    const total = lines.reduce((sum, line) => sum + Number(line.unitPrice) * line.quantity, 0).toFixed(2);
    const placedAt = daysAgo(plan.days, 9 + n);

    const [order] = await db
      .insert(t.customerOrder)
      .values({
        orderNumber: `SOL-26${String(1001 + n)}`,
        customerId: customerIds[plan.customer],
        statusCode: plan.status,
        orderDate: placedAt,
        totalAmount: total,
        deliveryStreet: person.address.street,
        deliveryCity: person.address.city,
        deliveryPhone: person.phone,
        deliveryNotes: person.address.notes,
      })
      .returning({ orderId: t.customerOrder.orderId });

    await db.insert(t.orderItem).values(lines.map((line) => ({ orderId: order.orderId, ...line })));
    await db.insert(t.orderStatusHistory).values(
      statusPath(plan.status).map((status, step) => ({
        orderId: order.orderId,
        statusCode: status,
        changedBy: step === 0 || status === "CANCELLED" ? customerIds[plan.customer] : staffId,
        changedAt: new Date(placedAt.getTime() + step * 86_400_000),
      })),
    );

    const paid = plan.method === "ONLINE_SIM" || plan.status === "DELIVERED";
    await db.insert(t.payment).values({
      orderId: order.orderId,
      method: plan.method,
      status: paid ? "PAID" : "PENDING",
      amount: total,
      transactionRef: plan.method === "ONLINE_SIM" ? `SIM-${order.orderId}-${placedAt.getTime().toString(36)}` : null,
      cardLast4: plan.method === "ONLINE_SIM" ? "4242" : null,
    });
  }
}

/** A week of sign-in history, so the audit log has something to show on day one. */
async function seedSignInHistory(managerId: number, employeeIds: number[]) {
  const [rana, omar] = employeeIds;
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

/** Real staff changes, made the way the app makes them, so the triggers write their audit entries. */
async function seedStaffChanges(managerId: number, employeeIds: number[]) {
  const [rana, omar] = employeeIds;
  const manager = { accountId: managerId, roleCode: "MANAGER" } as const;

  await withActor(manager, (tx) =>
    tx.insert(t.staffPermission).values({ staffId: rana, permissionCode: "ADJUST_STOCK", grantedBy: managerId }),
  );
  await withActor(manager, (tx) =>
    tx.update(t.product).set({ price: "129.00" }).where(eq(t.product.name, "Tempo Road Runner")),
  );
  await withActor(manager, (tx) =>
    tx.update(t.product).set({ lowStockThreshold: 5 }).where(eq(t.product.name, "Hex Dumbbell 10 kg")),
  );

  await withActor({ accountId: rana, roleCode: "EMPLOYEE" }, async (tx) => {
    const [guards] = await tx
      .select({ productId: t.product.productId })
      .from(t.product)
      .where(eq(t.product.name, "Shin Guards Lite"));
    await tx
      .update(t.productVariant)
      .set({ stockQuantity: 14 })
      .where(and(eq(t.productVariant.productId, guards.productId), eq(t.productVariant.size, "M")));
  });

  await withActor({ accountId: omar, roleCode: "EMPLOYEE" }, async (tx) => {
    const [order] = await tx
      .update(t.customerOrder)
      .set({ statusCode: "PROCESSING", updatedAt: new Date() })
      .where(eq(t.customerOrder.orderNumber, "SOL-261004"))
      .returning({ orderId: t.customerOrder.orderId });
    await tx.insert(t.orderStatusHistory).values({ orderId: order.orderId, statusCode: "PROCESSING", changedBy: omar });
  });
}

export async function seedDatabase() {
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(t.account);
  if (count > 0) {
    return { skipped: true };
  }

  const { managerId, employeeIds, customerIds } = await seedPeople();
  const variants = await seedCatalog();
  await seedOrders(customerIds, employeeIds[1], variants);
  await seedSignInHistory(managerId, employeeIds);
  await seedStaffChanges(managerId, employeeIds);
  return { skipped: false };
}
