import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import ReportsPage from "@/app/office/reports/page";
import { startSession } from "@/server/auth/sessions";
import { db } from "@/server/db";
import { customerOrder, orderItem, payment, product, productVariant, staffPermission } from "@/server/db/schema";
import { addCatalog, addProduct, type Catalog } from "@/server/db/seed/loaders";
import { lowStockReport, readRange, salesByPeriod, salesByProduct, salesBySport } from "@/server/modules/reports/sales";
import { auditFor, createAccount, meta } from "./helpers";
import { eq } from "drizzle-orm";

const request = vi.hoisted(() => ({ token: "" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (request.token ? { value: request.token } : undefined) }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  redirect: (url: string) => {
    throw new Error(`Redirect to ${url}`);
  },
  forbidden: () => {
    throw new Error("Forbidden");
  },
}));

// FR-MGR-18 to FR-MGR-22. Beirut is UTC+2 in winter and UTC+3 in summer (daylight saving),
// so each boundary is written in UTC and named in Beirut time.
let catalog: Catalog;
let customerId: number;
let manager: { accountId: number };
const v: Record<string, number> = {};
let orderNo = 0;

type Line = [variant: string, quantity: number, unitPrice: string];

async function order(
  at: string,
  status: "PENDING" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED",
  lines: Line[],
) {
  const total = lines.reduce((sum, [, q, price]) => sum + q * Number(price), 0).toFixed(2);
  const [created] = await db
    .insert(customerOrder)
    .values({
      orderNumber: `SR-${++orderNo}`,
      customerId,
      statusCode: status,
      orderDate: new Date(at),
      totalAmount: total,
      deliveryStreet: "Hamra St",
      deliveryCity: "Beirut",
      deliveryPhone: "71 000 000",
    })
    .returning();
  await db.insert(orderItem).values(
    lines.map(([variant, quantity, unitPrice]) => ({
      orderId: created.orderId,
      variantId: v[variant],
      quantity,
      unitPrice,
    })),
  );
  return created.orderId;
}

const january = { from: "2026-01-10", to: "2026-01-12" };

beforeAll(async () => {
  const customer = await createAccount({ role: "CUSTOMER" });
  customerId = customer.accountId;
  manager = await createAccount({ role: "MANAGER" });
  catalog = await addCatalog(["Footwear", "Equipment"], ["Running", "Football", "Yoga"]);

  // Sales products: plenty of stock, so they stay out of the low-stock report.
  const shoe = await addProduct(
    { name: "Road Shoe", category: "Footwear", sport: "Running", price: "100.00", variants: [["42", "Black", 50]] },
    catalog,
    "RSH",
  );
  const ball = await addProduct(
    { name: "Match Ball", category: "Equipment", sport: "Football", price: "30.00", variants: [["5", "White", 50]] },
    catalog,
    "MB",
  );
  const mat = await addProduct(
    { name: "Yoga Mat", category: "Equipment", sport: "Yoga", price: "40.00", variants: [["One", "Purple", 50]] },
    catalog,
    "YM",
  );
  v.shoe = shoe.variants[0].variantId;
  v.ball = ball.variants[0].variantId;
  v.mat = mat.variants[0].variantId;

  // January window, Beirut UTC+2. Unit prices differ from today's prices on purpose.
  await order("2026-01-09T21:59:59Z", "DELIVERED", [["shoe", 1, "100.00"]]); // Jan 9, 23:59:59: before the range
  await order("2026-01-09T22:00:00Z", "PENDING", [
    ["shoe", 1, "90.00"],
    ["ball", 2, "25.00"],
  ]); // Jan 10, 00:00:00: first instant of the range
  await order("2026-01-11T10:00:00Z", "SHIPPED", [["shoe", 1, "95.00"]]);
  await order("2026-01-11T10:00:00Z", "CANCELLED", [["shoe", 5, "100.00"]]); // never counts
  const refunded = await order("2026-01-12T21:59:59Z", "DELIVERED", [["mat", 1, "40.00"]]); // Jan 12, 23:59:59
  await db.insert(payment).values({ orderId: refunded, method: "ONLINE_SIM", status: "REFUNDED", amount: "40.00" });
  await order("2026-01-12T22:00:00Z", "PROCESSING", [["ball", 1, "30.00"]]); // Jan 13, 00:00:00: after the range

  // July window, Beirut UTC+3.
  await order("2026-07-14T20:59:59Z", "PENDING", [["mat", 1, "40.00"]]); // Jul 14, 23:59:59
  await order("2026-07-14T21:00:00Z", "PENDING", [["mat", 3, "38.00"]]); // Jul 15, 00:00:00

  // February: only a cancelled order.
  await order("2026-02-03T10:00:00Z", "CANCELLED", [["ball", 1, "30.00"]]);

  // Today's prices change after the sales; reports must not follow them.
  await db.update(product).set({ price: "999.00" }).where(eq(product.productId, shoe.productId));
});

beforeEach(() => {
  request.token = "";
});

describe("FR-MGR-18 sales by period", () => {
  it("counts orders and sales inside the range, both Beirut days included", async () => {
    expect(await salesByPeriod(january)).toEqual({
      range: january,
      orders: 3,
      quantity: 5,
      sales: "275.00",
      days: [
        { day: "2026-01-10", orders: 1, quantity: 3, sales: "140.00" },
        { day: "2026-01-11", orders: 1, quantity: 1, sales: "95.00" },
        { day: "2026-01-12", orders: 1, quantity: 1, sales: "40.00" },
      ],
    });
  });

  it("treats a one-day range as that whole Beirut day, and moves the boundary with daylight saving", async () => {
    expect(await salesByPeriod({ from: "2026-01-10", to: "2026-01-10" })).toMatchObject({ orders: 1, sales: "140.00" });
    expect(await salesByPeriod({ from: "2026-01-09", to: "2026-01-09" })).toMatchObject({ orders: 1, sales: "100.00" });
    expect(await salesByPeriod({ from: "2026-01-13", to: "2026-01-13" })).toMatchObject({ orders: 1, sales: "30.00" });
    expect(await salesByPeriod({ from: "2026-07-15", to: "2026-07-15" })).toMatchObject({
      orders: 1,
      quantity: 3,
      sales: "114.00",
      days: [{ day: "2026-07-15" }],
    });
    expect(await salesByPeriod({ from: "2026-07-14", to: "2026-07-14" })).toMatchObject({ orders: 1, sales: "40.00" });
  });

  it("leaves out cancelled orders, uses the stored unit price, and does not subtract refunds", async () => {
    // The cancelled $500 order on Jan 11 is ignored; the shoe sold at $95 though it now costs $999;
    // the refunded mat order on Jan 12 still counts its $40.
    expect(await salesByPeriod({ from: "2026-01-11", to: "2026-01-12" })).toMatchObject({
      orders: 2,
      sales: "135.00",
    });
    expect(await salesByPeriod({ from: "2026-02-01", to: "2026-02-28" })).toEqual({
      range: { from: "2026-02-01", to: "2026-02-28" },
      orders: 0,
      quantity: 0,
      sales: "0.00",
      days: [],
    });
  });
});

describe("FR-MGR-19 and FR-MGR-20 sales by product and by sport", () => {
  it("groups sold quantity and value by product, best sellers first", async () => {
    expect(await salesByProduct(january)).toMatchObject([
      { name: "Road Shoe", sport: "Running", quantity: 2, sales: "185.00" },
      { name: "Match Ball", sport: "Football", quantity: 2, sales: "50.00" },
      { name: "Yoga Mat", sport: "Yoga", quantity: 1, sales: "40.00" },
    ]);
  });

  it("groups sold quantity and value by sport", async () => {
    expect(await salesBySport(january)).toMatchObject([
      { name: "Running", quantity: 2, sales: "185.00" },
      { name: "Football", quantity: 2, sales: "50.00" },
      { name: "Yoga", quantity: 1, sales: "40.00" },
    ]);
  });

  it("returns nothing for a range with no sales or only cancelled ones", async () => {
    for (const range of [
      { from: "2025-01-01", to: "2025-12-31" },
      { from: "2026-02-01", to: "2026-02-28" },
    ]) {
      expect(await salesByProduct(range)).toEqual([]);
      expect(await salesBySport(range)).toEqual([]);
    }
  });
});

describe("FR-MGR-21 low-stock report", () => {
  it("lists active sizes with stock from 1 up to the threshold, and leaves out zero and inactive ones", async () => {
    const tee = await addProduct(
      {
        name: "Training Tee",
        category: "Footwear",
        sport: "Running",
        price: "20.00",
        threshold: 5,
        variants: [
          ["S", "Red", 0, "TT-S"], // out of stock: not low
          ["M", "Red", 1, "TT-M"],
          ["L", "Red", 5, "TT-L"], // at the threshold: low
          ["XL", "Red", 6, "TT-XL"], // above it
          ["XS", "Red", 2, "TT-XS"], // inactive below
        ],
      },
      catalog,
      "TT",
    );
    await db.update(productVariant).set({ isActive: false }).where(eq(productVariant.sku, "TT-XS"));
    await addProduct(
      {
        name: "Grip Tape",
        category: "Equipment",
        sport: "Football",
        price: "5.00",
        threshold: 2,
        variants: [
          ["One", "Black", 3, "GT-3"], // above its own threshold of 2
          ["One", "White", 2, "GT-2"],
        ],
      },
      catalog,
      "GT",
    );

    expect(await lowStockReport()).toEqual([
      expect.objectContaining({
        productName: "Training Tee",
        sku: "TT-M",
        size: "M",
        color: "Red",
        quantity: 1,
        threshold: 5,
      }),
      expect.objectContaining({
        productName: "Grip Tape",
        sku: "GT-2",
        size: "One",
        color: "White",
        quantity: 2,
        threshold: 2,
      }),
      expect.objectContaining({
        productName: "Training Tee",
        sku: "TT-L",
        size: "L",
        color: "Red",
        quantity: 5,
        threshold: 5,
      }),
    ]);

    // Raising the threshold brings the 6-unit size in at once.
    await db.update(product).set({ lowStockThreshold: 6 }).where(eq(product.productId, tee.productId));
    expect((await lowStockReport()).map((row) => row.sku)).toEqual(["TT-M", "GT-2", "TT-L", "TT-XL"]);
    await db.update(product).set({ lowStockThreshold: 5 }).where(eq(product.productId, tee.productId));
  });
});

describe("report dates", () => {
  it("defaults to this month so far in Beirut", () => {
    // 23:30 UTC on 15 March is already 16 March in Beirut.
    expect(readRange({}, new Date("2026-03-15T23:30:00Z"))).toEqual({
      ok: true,
      range: { from: "2026-03-01", to: "2026-03-16" },
    });
    expect(readRange({ from: "2026-01-10", to: "2026-01-12" })).toEqual({ ok: true, range: january });
  });

  it("refuses dates that are not real or are reversed", () => {
    expect(readRange({ from: "2026-02-30", to: "2026-03-01" })).toMatchObject({
      ok: false,
      error: "Enter both dates as real calendar dates.",
    });
    expect(readRange({ from: "yesterday", to: "2026-03-01" })).toMatchObject({ ok: false });
    expect(readRange({ from: "2026-03-02", to: "2026-03-01" })).toMatchObject({
      ok: false,
      error: "The start date must be on or before the end date.",
    });
  });
});

describe("FR-MGR-22 and access to the reports page", () => {
  async function signIn(accountId: number) {
    request.token = await startSession(accountId, meta);
  }
  const render = (params: Record<string, string>) =>
    ReportsPage({ params: Promise.resolve({}), searchParams: Promise.resolve(params) }).then(renderToStaticMarkup);

  it("shows each report to a manager, with clear messages when there is nothing to show", async () => {
    await signIn(manager.accountId);

    const period = await render({ report: "period", ...january });
    expect(period).toContain("Sales from 10 Jan 2026 to 12 Jan 2026");
    expect(period).toContain("$275.00");

    expect(await render({ report: "product", ...january })).toContain("Road Shoe");
    expect(await render({ report: "sport", ...january })).toContain("Football");
    expect(await render({ report: "low-stock" })).toContain("TT-M");

    for (const report of ["period", "product", "sport"]) {
      expect(await render({ report, from: "2026-02-01", to: "2026-02-28" })).toContain(
        "No sales from 1 Feb 2026 to 28 Feb 2026.",
      );
    }
    expect(await render({ report: "period", from: "2026-03-02", to: "2026-03-01" })).toContain(
      "The start date must be on or before the end date.",
    );
  });

  it("explains an empty low-stock report", async () => {
    await signIn(manager.accountId);
    const low = await db
      .update(productVariant)
      .set({ isActive: false })
      .where(eq(productVariant.isActive, true))
      .returning({ id: productVariant.variantId });
    try {
      expect(await render({ report: "low-stock" })).toContain("No sizes are low on stock.");
    } finally {
      for (const { id } of low)
        await db.update(productVariant).set({ isActive: true }).where(eq(productVariant.variantId, id));
    }
  });

  it("refuses an employee without VIEW_SALES_REPORTS and logs the attempt", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    await signIn(employee.accountId);
    await expect(render({ report: "period", ...january })).rejects.toThrow("Forbidden");
    expect(await auditFor(employee.accountId, "ACCESS_DENIED")).toMatchObject([{ details: "VIEW_SALES_REPORTS" }]);
  });

  it("opens the reports to an employee a manager granted VIEW_SALES_REPORTS", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    await db
      .insert(staffPermission)
      .values({ staffId: employee.accountId, grantedBy: manager.accountId, permissionCode: "VIEW_SALES_REPORTS" });
    await signIn(employee.accountId);
    expect(await render({ report: "period", ...january })).toContain("$275.00");
  });

  it("refuses customers and sends guests to sign in", async () => {
    const customer = await createAccount({ role: "CUSTOMER" });
    await signIn(customer.accountId);
    await expect(render({})).rejects.toThrow("Forbidden");

    request.token = "";
    await expect(render({})).rejects.toThrow("Redirect to /login");
  });
});
