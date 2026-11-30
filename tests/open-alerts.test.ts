import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { productVariant, stockAlert } from "@/server/db/schema";
import { saveVariant } from "@/server/modules/catalog/manage";
import { listOpenAlerts } from "@/server/modules/inventory/open-alerts";
import { createProduct } from "./fixtures";
import { createAccount } from "./helpers";

describe("FR-MGR-26 low-stock alerts on the manager dashboard", () => {
  it("TC-MGR-26-01 shows each open alert with its details, and drops only the restocked one", async () => {
    const rana = await createAccount({ role: "EMPLOYEE", fullName: "Rana Khoury" });
    const maya = await createAccount({ role: "MANAGER", fullName: "Maya Haddad" });
    const size41 = await createProduct({ stock: 5 });
    const size42 = await createProduct({ stock: 4 });

    await db.insert(stockAlert).values([
      { variantId: size41.variantId, sentBy: rana.accountId, quantityAtSend: 5 },
      { variantId: size42.variantId, sentBy: rana.accountId, quantityAtSend: 4 },
    ]);

    const before = await listOpenAlerts();
    const mine = before.filter((a) => [size41.variantId, size42.variantId].includes(a.variantId));
    expect(mine).toHaveLength(2);
    expect(mine[0]).toMatchObject({
      productName: size41.name,
      size: "M",
      color: "Black",
      quantity: 5,
      sentBy: "Rana Khoury",
    });
    expect(mine[0].sentAt).toBeInstanceOf(Date);

    // The manager restocks size 42 from the product page: its alert closes, the other stays.
    const [v] = await db
      .select()
      .from(productVariant)
      .where(and(eq(productVariant.variantId, size42.variantId)));
    await saveVariant({ accountId: maya.accountId, roleCode: "MANAGER" }, size42.productId, v.variantId, {
      sku: v.sku,
      size: v.size,
      color: v.color,
      stockQuantity: "20",
      isActive: true,
    });

    const after = (await listOpenAlerts()).map((a) => a.variantId);
    expect(after).toContain(size41.variantId);
    expect(after).not.toContain(size42.variantId);
  });
});
