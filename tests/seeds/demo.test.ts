import { existsSync } from "node:fs";
import { join } from "node:path";
import { eq, isNull } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { permissionsOf } from "@/server/auth/access";
import { signIn } from "@/server/auth/sign-in";
import { db } from "@/server/db";
import { account, auditLog, product, stockAlert } from "@/server/db/schema";
import { seedDatabase } from "@/server/db/seed";
import { meta } from "../helpers";

beforeAll(async () => {
  expect(await seedDatabase("demo")).toEqual({ skipped: false });
}, 60_000);

describe("demo data", () => {
  it("signs in the demo manager, Adem Hamizi", async () => {
    expect(await signIn("manager@solace.test", "Manager-Solace-2026", meta)).toMatchObject({
      ok: true,
      roleCode: "MANAGER",
    });
    const [manager] = await db.select().from(account).where(eq(account.email, "manager@solace.test"));
    expect(manager.fullName).toBe("Adem Hamizi");
  });

  it("loads the catalogue with brands", async () => {
    const rows = await db.select().from(product);
    expect(rows).toHaveLength(50);
    expect(rows.every((row) => row.brand)).toBe(true);
    for (const row of rows) {
      expect(existsSync(join("public", row.imageUrl ?? "missing")), `photo for ${row.name}`).toBe(true);
    }
  });

  it("gives Rana a granted ADJUST_STOCK, with one alert open and one closed by the manager", async () => {
    const [rana] = await db.select().from(account).where(eq(account.email, "rana@solace.test"));
    expect(await permissionsOf(rana.accountId, "EMPLOYEE")).toContain("ADJUST_STOCK");

    const alerts = await db.select().from(stockAlert);
    expect(alerts).toHaveLength(2);
    expect(await db.select().from(stockAlert).where(isNull(stockAlert.closedAt))).toHaveLength(1);
  });

  it("leaves the audit log with real trigger entries", async () => {
    const events = (await db.select({ event: auditLog.eventType }).from(auditLog)).map((row) => row.event);
    for (const event of [
      "PERMISSION_GRANTED",
      "PRICE_CHANGED",
      "THRESHOLD_CHANGED",
      "STOCK_CHANGED",
      "ORDER_STATUS_CHANGED",
    ]) {
      expect(events).toContain(event);
    }
  });

  it("does nothing when run a second time", async () => {
    expect(await seedDatabase("demo")).toEqual({ skipped: true });
  });
});
