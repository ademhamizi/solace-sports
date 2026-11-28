import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { accessSummary, permissionsOf } from "@/server/auth/access";
import { Permission } from "@/server/auth/permissions";
import { db, withActor } from "@/server/db";
import { permission, staffPermission } from "@/server/db/schema";
import { auditFor, createAccount } from "../helpers";

const backOffice = [Permission.ViewOrders, Permission.ViewStock, Permission.ManageCatalog, Permission.ViewAuditLog];

describe("FR-SYS-06 access check", () => {
  it("TC-SYS-06-01 gives customers none of the back-office permissions", async () => {
    const customer = await createAccount();
    const granted = await permissionsOf(customer.accountId, "CUSTOMER");

    expect(granted.sort()).toEqual(
      [Permission.CancelOwnOrder, Permission.ManageOwnAccount, Permission.PlaceOrders].sort(),
    );
    for (const code of backOffice) expect(granted).not.toContain(code);
  });

  it("TC-SYS-06-03 gives an employee ADJUST_STOCK only after a manager grants it", async () => {
    const manager = await createAccount({ role: "MANAGER" });
    const employee = await createAccount({ role: "EMPLOYEE" });

    expect(await permissionsOf(employee.accountId, "EMPLOYEE")).not.toContain(Permission.AdjustStock);
    await db
      .insert(staffPermission)
      .values({ staffId: employee.accountId, permissionCode: "ADJUST_STOCK", grantedBy: manager.accountId });
    expect(await permissionsOf(employee.accountId, "EMPLOYEE")).toContain(Permission.AdjustStock);
  });

  it("TC-SYS-06-04 refuses by default: no role holds a permission Table 2 does not list for it", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    const granted = await permissionsOf(employee.accountId, "EMPLOYEE");

    expect(granted.sort()).toEqual(
      [Permission.ViewOrders, Permission.UpdateOrderStatus, Permission.CancelAnyOrder, Permission.ViewStock].sort(),
    );
  });

  it("gives managers every staff permission and nothing meant for customers", async () => {
    const manager = await createAccount({ role: "MANAGER" });
    const granted = await permissionsOf(manager.accountId, "MANAGER");

    expect(granted).toHaveLength(10);
    expect(granted).not.toContain(Permission.PlaceOrders);
  });

  it("keeps the code's permission list in step with the database", async () => {
    const rows = await db.select({ code: permission.permissionCode }).from(permission);
    expect(rows.map((row) => row.code).sort()).toEqual(Object.values(Permission).sort());
  });

  it("explains where each permission comes from", async () => {
    const manager = await createAccount({ role: "MANAGER", fullName: "Nadine Khalil" });
    const employee = await createAccount({ role: "EMPLOYEE" });
    await db
      .insert(staffPermission)
      .values({ staffId: employee.accountId, permissionCode: "VIEW_SALES_REPORTS", grantedBy: manager.accountId });

    const summary = await accessSummary(employee.accountId, "EMPLOYEE");
    expect(summary.find((line) => line.code === "VIEW_SALES_REPORTS")).toMatchObject({ grantedBy: "Nadine Khalil" });
    expect(summary.find((line) => line.code === "VIEW_ORDERS")).toMatchObject({ grantedBy: null });
  });
});

describe("FR-SYS-07 grants", () => {
  it("TC-SYS-07-01 records who granted a permission and when", async () => {
    const manager = await createAccount({ role: "MANAGER" });
    const employee = await createAccount({ role: "EMPLOYEE" });

    await db
      .insert(staffPermission)
      .values({ staffId: employee.accountId, permissionCode: "MANAGE_GEAR_RULES", grantedBy: manager.accountId });

    const [grant] = await db.select().from(staffPermission).where(eq(staffPermission.staffId, employee.accountId));
    expect(grant).toMatchObject({ grantedBy: manager.accountId, permissionCode: "MANAGE_GEAR_RULES" });
    expect(Date.now() - grant.grantedAt.getTime()).toBeLessThan(10_000);

    const [entry] = await auditFor(manager.accountId, "PERMISSION_GRANTED");
    expect(entry).toMatchObject({
      entityId: String(employee.accountId),
      newValue: { permission: "MANAGE_GEAR_RULES" },
    });
  });

  it("TC-SYS-07-02 refuses permissions that cannot be delegated, and grants to disabled employees", async () => {
    const manager = await createAccount({ role: "MANAGER" });
    const employee = await createAccount({ role: "EMPLOYEE" });
    const disabled = await createAccount({ role: "EMPLOYEE", status: "DISABLED" });

    await expect(
      db
        .insert(staffPermission)
        .values({ staffId: employee.accountId, permissionCode: "VIEW_AUDIT_LOG", grantedBy: manager.accountId }),
    ).rejects.toThrow();
    await expect(
      db
        .insert(staffPermission)
        .values({ staffId: disabled.accountId, permissionCode: "ADJUST_STOCK", grantedBy: manager.accountId }),
    ).rejects.toThrow();
  });

  it("TC-SYS-07-03 lets only a manager grant, and only to employees", async () => {
    const manager = await createAccount({ role: "MANAGER" });
    const employee = await createAccount({ role: "EMPLOYEE" });
    const colleague = await createAccount({ role: "EMPLOYEE" });

    await expect(
      db
        .insert(staffPermission)
        .values({ staffId: colleague.accountId, permissionCode: "ADJUST_STOCK", grantedBy: employee.accountId }),
    ).rejects.toThrow();
    await expect(
      db
        .insert(staffPermission)
        .values({ staffId: manager.accountId, permissionCode: "ADJUST_STOCK", grantedBy: manager.accountId }),
    ).rejects.toThrow();
  });

  it("records who withdrew a grant", async () => {
    const manager = await createAccount({ role: "MANAGER" });
    const employee = await createAccount({ role: "EMPLOYEE" });
    await db
      .insert(staffPermission)
      .values({ staffId: employee.accountId, permissionCode: "ADJUST_STOCK", grantedBy: manager.accountId });

    await withActor({ accountId: manager.accountId, roleCode: "MANAGER" }, (tx) =>
      tx
        .delete(staffPermission)
        .where(
          and(eq(staffPermission.staffId, employee.accountId), eq(staffPermission.permissionCode, "ADJUST_STOCK")),
        ),
    );

    const [entry] = await auditFor(manager.accountId, "PERMISSION_REVOKED");
    expect(entry).toMatchObject({ entityId: String(employee.accountId), oldValue: { permission: "ADJUST_STOCK" } });
  });
});
