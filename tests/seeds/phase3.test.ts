import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { permissionsOf } from "@/server/auth/access";
import { signIn } from "@/server/auth/sign-in";
import { db } from "@/server/db";
import {
  account,
  customerOrder,
  orderItem,
  payment,
  product,
  productVariant,
  sport,
  stockAlert,
} from "@/server/db/schema";
import { seedDatabase } from "@/server/db/seed";
import { countStockShortages } from "@/server/modules/inventory/queries";
import { countWorkQueueOrders } from "@/server/modules/orders/queries";
import { lowStockReport, salesByPeriod, salesByProduct, salesBySport } from "@/server/modules/reports/sales";
import { meta } from "../helpers";

beforeAll(async () => {
  expect(await seedDatabase("phase3")).toEqual({ skipped: false });
}, 60_000);

const order = async (orderNumber: string) => {
  const [row] = await db.select().from(customerOrder).where(eq(customerOrder.orderNumber, orderNumber));
  return row;
};

describe("Phase III Appendix F test data", () => {
  it("signs in the accounts with the passwords Table 14 gives", async () => {
    const accounts: [string, string][] = [
      ["customer1@test.com", "RunFast2026"],
      ["customer2@test.com", "RunFast2027"],
      ["employee1@solace.com", "Solace-Staff-2026"],
      ["rana.khoury@solacesports.test", "GreenTrack-Shoes-26"],
      ["maya.haddad@solacesports.test", "Red-Stadium-Lights-44"],
      ["customer1@example.com", "Blue-Harbor-2026"],
      ["employee1@example.com", "Quiet-River-Stone-81"],
      ["manager1@example.com", "Silver-Cedar-Window-7"],
    ];
    for (const [email, password] of accounts) {
      expect(await signIn(email, password, meta), email).toMatchObject({ ok: true });
    }
  });

  it("keeps Ziad Mansour disabled and gives Rana and Omar no grants", async () => {
    expect((await signIn("ziad.mansour@solacesports.test", "Solace-Test-Staff-2026", meta)).ok).toBe(false);

    for (const email of ["rana.khoury@solacesports.test", "omar.saleh@solacesports.test"]) {
      const [row] = await db.select().from(account).where(eq(account.email, email));
      expect(await permissionsOf(row.accountId, "EMPLOYEE")).not.toContain("ADJUST_STOCK");
    }
  });

  it("counts both Appendix F fixture groups in the staff dashboard", async () => {
    expect(await countWorkQueueOrders()).toEqual({ pending: 3, processing: 1, shipped: 2 });
    expect(await countStockShortages()).toEqual({ low: 3, out: 2 });
  });

  it("stocks Running Shoe X1 by size with the listed SKUs", async () => {
    const variants = await db
      .select({ sku: productVariant.sku, stock: productVariant.stockQuantity })
      .from(productVariant)
      .innerJoin(product, eq(product.productId, productVariant.productId))
      .where(eq(product.name, "Running Shoe X1"));
    expect(Object.fromEntries(variants.map((v) => [v.sku, v.stock]))).toEqual({
      "RS-X1-40-BLK": 6,
      "RS-X1-41-BLK": 5,
      "RS-X1-42-BLK": 4,
      "RS-X1-43-BLK": 0,
      "RS-X1-44-BLK": 12,
    });
  });

  it("matches orders SO-2001 to SO-2007 and order 1001", async () => {
    const expected = {
      "SO-2001": ["PENDING", "85.00"],
      "SO-2002": ["PENDING", "40.00"],
      "SO-2003": ["PROCESSING", "120.00"],
      "SO-2004": ["SHIPPED", "50.00"],
      "SO-2005": ["DELIVERED", "40.00"],
      "SO-2006": ["CANCELLED", "60.00"],
      "SO-2007": ["SHIPPED", "60.00"],
      "1001": ["PENDING", "80.00"],
    };
    for (const [number, [status, total]] of Object.entries(expected)) {
      expect(await order(number), number).toMatchObject({ statusCode: status, totalAmount: total });
    }

    const so2001 = await order("SO-2001");
    expect(await db.select().from(orderItem).where(eq(orderItem.orderId, so2001.orderId))).toHaveLength(2);
    const [paid] = await db
      .select()
      .from(payment)
      .where(eq(payment.orderId, (await order("SO-2002")).orderId));
    expect(paid).toMatchObject({ method: "ONLINE_SIM", status: "PAID" });
  });

  it("has Basketball with no products and no open low-stock alerts", async () => {
    const [basketball] = await db.select().from(sport).where(eq(sport.name, "Basketball"));
    expect(await db.select().from(product).where(eq(product.sportId, basketball.sportId))).toHaveLength(0);
    expect(await db.select().from(stockAlert)).toHaveLength(0);
  });

  it("gives the sales reports for 1 to 5 November 2026, without the cancelled SO-2006 (FR-MGR-18 to 21)", async () => {
    const range = { from: "2026-11-01", to: "2026-11-05" };
    expect(await salesByPeriod(range)).toMatchObject({ orders: 7, quantity: 10, sales: "475.00" });
    expect(await salesByProduct(range)).toMatchObject([
      { name: "Running Shoe X1", quantity: 4, sales: "240.00" },
      { name: "Yoga Mat", quantity: 2, sales: "80.00" },
      { name: "Running shoes", quantity: 1, sales: "80.00" },
      { name: "Sports Socks", quantity: 3, sales: "75.00" },
    ]);
    expect(await salesBySport(range)).toMatchObject([
      { name: "Running", quantity: 8, sales: "395.00" },
      { name: "Yoga", quantity: 2, sales: "80.00" },
    ]);
    expect((await lowStockReport()).map((row) => [row.sku, row.quantity, row.threshold])).toEqual([
      ["FB-01", 3, 5],
      ["RS-X1-42-BLK", 4, 5],
      ["RS-X1-41-BLK", 5, 5],
    ]);
  });
});
