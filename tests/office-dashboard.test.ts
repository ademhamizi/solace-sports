import { and, eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import OfficeHome from "@/app/office/page";
import { Permission } from "@/server/auth/permissions";
import { startSession } from "@/server/auth/sessions";
import { db } from "@/server/db";
import {
  customerOrder,
  product,
  productVariant,
  rolePermission,
  stockAlert,
  type OrderStatusCode,
} from "@/server/db/schema";
import { countStockShortages } from "@/server/modules/inventory/queries";
import { countWorkQueueOrders } from "@/server/modules/orders/queries";
import { createProduct } from "./fixtures";
import { auditFor, createAccount, meta } from "./helpers";

const request = vi.hoisted(() => ({ token: "" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: request.token }) }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  forbidden: () => {
    throw new Error("Forbidden");
  },
}));

const orderLinks = [
  "/office/orders?status=PENDING",
  "/office/orders?status=PROCESSING",
  "/office/orders?status=SHIPPED",
];
const stockLinks = ["/office/stock?status=low", "/office/stock?status=out"];

async function renderDashboard(accountId: number) {
  request.token = await startSession(accountId, meta);
  return renderToStaticMarkup(await OfficeHome());
}

function expectStats(html: string, links: string[], counts: number[]) {
  links.forEach((link, index) => {
    const card = html.split(`href="${link}"`)[1]?.split("</a>")[0];
    expect(card).toContain(`tabular-nums">${counts[index]}</span>`);
  });
}

describe("Office dashboard", () => {
  it("renders all five counts as zero when an employee has no orders or variants to view", async () => {
    const employee = await createAccount({ role: "EMPLOYEE", fullName: "Dashboard Employee" });
    const html = await renderDashboard(employee.accountId);
    expectStats(html, [...orderLinks, ...stockLinks], [0, 0, 0, 0, 0]);
    expect(html).toContain("Dashboard.");
    expect(html).toContain("Your access");
  });

  it("renders the requested counts for managers, including inactive catalog stock", async () => {
    const manager = await createAccount({ role: "MANAGER" });
    const employee = await createAccount({ role: "EMPLOYEE" });
    const customer = await createAccount();
    const statuses: OrderStatusCode[] = [
      "PENDING",
      "PENDING",
      "PROCESSING",
      "SHIPPED",
      "SHIPPED",
      "SHIPPED",
      "DELIVERED",
      "CANCELLED",
    ];
    await db.insert(customerOrder).values(
      statuses.map((statusCode, index) => ({
        orderNumber: `DASH-${index}`,
        customerId: customer.accountId,
        statusCode,
        totalAmount: "10.00",
        deliveryStreet: "Hamra St",
        deliveryCity: "Beirut",
        deliveryPhone: "+961 1 000 000",
      })),
    );

    const item = await createProduct({ stock: 0 });
    await db.update(product).set({ isActive: false }).where(eq(product.productId, item.productId));
    await db.insert(productVariant).values([
      { productId: item.productId, sku: "DASH-ONE", size: "S", color: "Blue", stockQuantity: 1 },
      { productId: item.productId, sku: "DASH-THRESHOLD", size: "M", color: "Blue", stockQuantity: 5, isActive: false },
      { productId: item.productId, sku: "DASH-ABOVE", size: "L", color: "Blue", stockQuantity: 6 },
    ]);
    const zeroThreshold = await createProduct({ stock: 1 });
    await db.update(product).set({ lowStockThreshold: 0 }).where(eq(product.productId, zeroThreshold.productId));
    await db.insert(productVariant).values({
      productId: zeroThreshold.productId,
      sku: "DASH-ZERO",
      size: "L",
      color: "Blue",
      stockQuantity: 0,
      isActive: false,
    });
    const inactiveVariant = await createProduct({ stock: 3 });
    await db
      .update(productVariant)
      .set({ isActive: false })
      .where(eq(productVariant.variantId, inactiveVariant.variantId));

    expect(await countWorkQueueOrders()).toEqual({ pending: 2, processing: 1, shipped: 3 });
    expect(await countStockShortages()).toEqual({ low: 3, out: 2 });
    await db.insert(stockAlert).values({ variantId: item.variantId, sentBy: employee.accountId, quantityAtSend: 0 });
    expect(await countStockShortages()).toEqual({ low: 3, out: 2 });

    const html = await renderDashboard(manager.accountId);
    expectStats(html, [...orderLinks, ...stockLinks], [2, 1, 3, 3, 2]);
    expect(html).not.toContain("/office/orders?status=DELIVERED");
    expect(html).not.toContain("/office/orders?status=CANCELLED");
  });

  it.each([
    { permission: Permission.ViewOrders, hidden: orderLinks, visible: stockLinks },
    { permission: Permission.ViewStock, hidden: stockLinks, visible: orderLinks },
  ])("hides only the group protected by a missing $permission grant", async ({ permission, hidden, visible }) => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    const [removed] = await db
      .delete(rolePermission)
      .where(and(eq(rolePermission.roleCode, "EMPLOYEE"), eq(rolePermission.permissionCode, permission)))
      .returning();
    try {
      const html = await renderDashboard(employee.accountId);
      for (const link of hidden) expect(html).not.toContain(link);
      for (const link of visible) expect(html).toContain(link);
      expect(html).toContain("Your access");
    } finally {
      await db.insert(rolePermission).values(removed);
    }
  });

  it("denies customers at the existing staff guard", async () => {
    const customer = await createAccount();
    await expect(renderDashboard(customer.accountId)).rejects.toThrow("Forbidden");
    expect(await auditFor(customer.accountId, "ACCESS_DENIED")).toMatchObject([{ details: "back office" }]);
  });
});
