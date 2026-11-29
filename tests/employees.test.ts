import { and, desc, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { permissionsOf } from "@/server/auth/access";
import { signIn } from "@/server/auth/sign-in";
import { db } from "@/server/db";
import { account, auditLog, session, staff, staffPermission } from "@/server/db/schema";
import {
  createEmployee,
  delegablePermissions,
  getEmployee,
  listEmployees,
  setEmployeeStatus,
  setGrants,
  updateEmployee,
} from "@/server/modules/accounts/employees";
import { createAccount, meta } from "./helpers";

// Phase III Section IX.C, employee accounts and permissions (FR-MGR-11 to FR-MGR-15, FR-SYS-07).
type Manager = { accountId: number; roleCode: "MANAGER" };
let manager: Manager;
let rana: Awaited<ReturnType<typeof createAccount>>;

const HALA_PASSWORD = "Purple-Tennis-Court-5";

beforeAll(async () => {
  const maya = await createAccount({ role: "MANAGER", fullName: "Maya Haddad" });
  manager = { accountId: maya.accountId, roleCode: "MANAGER" };
  rana = await createAccount({ role: "EMPLOYEE", fullName: "Rana Khoury", email: "rana.khoury@solacesports.test" });
});

const hala = (changes: Partial<Parameters<typeof createEmployee>[1]> = {}) => ({
  fullName: "Hala Nassif",
  email: "hala.nassif@solacesports.test",
  password: HALA_PASSWORD,
  grants: [],
  ...changes,
});

describe("FR-MGR-11 create an employee account", () => {
  it("TC-MGR-11-01 creates an active employee who can then sign in", async () => {
    const result = await createEmployee(manager, hala());
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const [created] = await db.select().from(account).where(eq(account.accountId, result.accountId));
    expect(created).toMatchObject({ roleCode: "EMPLOYEE", status: "ACTIVE", email: "hala.nassif@solacesports.test" });
    const [row] = await db.select().from(staff).where(eq(staff.staffId, result.accountId));
    expect(row.createdBy).toBe(manager.accountId);

    const signedIn = await signIn("hala.nassif@solacesports.test", HALA_PASSWORD, meta);
    expect(signedIn.ok).toBe(true);
  });

  it("TC-MGR-11-02 refuses a used or broken email, an empty name and a short password", async () => {
    const cases: [Parameters<typeof createEmployee>[1], string, RegExp][] = [
      [hala({ email: "rana.khoury@solacesports.test" }), "email", /already used/],
      [hala({ email: "hala.nassif" }), "email", /valid email/],
      [hala({ fullName: "", email: "hala.two@solacesports.test" }), "fullName", /full name/],
      [hala({ password: "Short12345", email: "hala.two@solacesports.test" }), "password", /at least 15/],
    ];
    for (const [input, fieldName, message] of cases) {
      const result = await createEmployee(manager, input);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.fieldErrors?.[fieldName]).toMatch(message);
    }
    expect(await db.select().from(account).where(eq(account.email, "hala.two@solacesports.test"))).toHaveLength(0);
  });

  it("gives the first Grant permissions at creation", async () => {
    const result = await createEmployee(
      manager,
      hala({ fullName: "Sami Aoun", email: "sami.aoun@solacesports.test", grants: ["VIEW_SALES_REPORTS"] }),
    );
    if (!result.ok) throw new Error("not created");
    expect(await permissionsOf(result.accountId, "EMPLOYEE")).toContain("VIEW_SALES_REPORTS");
  });

  it("refuses a manager-only permission at creation and creates nothing", async () => {
    const result = await createEmployee(
      manager,
      hala({ fullName: "Nada Saad", email: "nada.saad@solacesports.test", grants: ["MANAGE_EMPLOYEES"] }),
    );
    expect(result.ok).toBe(false);
    expect(await db.select().from(account).where(eq(account.email, "nada.saad@solacesports.test"))).toHaveLength(0);
  });
});

describe("FR-MGR-12 and FR-MGR-13 edit and disable", () => {
  it("TC-MGR-12-01 renames an employee, refuses a used email and disables the account", async () => {
    const omar = await createAccount({
      role: "EMPLOYEE",
      fullName: "Omar Saleh",
      email: "omar.saleh@solacesports.test",
    });

    expect((await updateEmployee(manager, omar.accountId, { fullName: "Omar K. Saleh", email: omar.email })).ok).toBe(
      true,
    );
    expect((await getEmployee(omar.accountId))?.fullName).toBe("Omar K. Saleh");

    const taken = await updateEmployee(manager, omar.accountId, {
      fullName: "Omar K. Saleh",
      email: "rana.khoury@solacesports.test",
    });
    expect(taken.ok).toBe(false);
    if (!taken.ok) expect(taken.fieldErrors?.email).toMatch(/already used/);

    expect((await setEmployeeStatus(manager, omar.accountId, "DISABLED")).ok).toBe(true);
    expect((await getEmployee(omar.accountId))?.status).toBe("DISABLED");
  });

  it("TC-MGR-13-01 stops a disabled employee from signing in and ends their open sessions", async () => {
    const ziad = await createAccount({ role: "EMPLOYEE", fullName: "Ziad Mansour" });
    const before = await signIn(ziad.email, ziad.password, meta);
    expect(before.ok).toBe(true);

    await setEmployeeStatus(manager, ziad.accountId, "DISABLED");
    expect(await db.select().from(session).where(eq(session.accountId, ziad.accountId))).toHaveLength(0);

    const after = await signIn(ziad.email, ziad.password, meta);
    // The same answer as a wrong password: "Invalid email or password." (FR-SYS-01).
    expect(after).toEqual({ ok: false, reason: "invalid" });

    expect((await signIn(rana.email, rana.password, meta)).ok).toBe(true);
  });

  it("records the status change with the manager's name", async () => {
    const tarek = await createAccount({ role: "EMPLOYEE", fullName: "Tarek Daher" });
    await setEmployeeStatus(manager, tarek.accountId, "DISABLED");
    await setEmployeeStatus(manager, tarek.accountId, "ACTIVE");

    const entries = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.eventType, "ACCOUNT_STATUS_CHANGED"), eq(auditLog.entityId, String(tarek.accountId))));
    expect(entries).toHaveLength(2);
    expect(entries.every((e) => e.accountId === manager.accountId)).toBe(true);
  });

  it("only manages employee accounts, never customers or managers", async () => {
    const shopper = await createAccount();
    const other = await createAccount({ role: "MANAGER" });
    expect((await setEmployeeStatus(manager, shopper.accountId, "DISABLED")).ok).toBe(false);
    expect((await updateEmployee(manager, other.accountId, { fullName: "X Y", email: "x@y.test" })).ok).toBe(false);
  });
});

describe("FR-MGR-14 and FR-MGR-15 grant and withdraw permissions", () => {
  it("TC-MGR-14-01 grants View sales reports, then withdraws it", async () => {
    const granted = await setGrants(manager, rana.accountId, ["VIEW_SALES_REPORTS"]);
    expect(granted).toMatchObject({ ok: true, granted: ["VIEW_SALES_REPORTS"], withdrawn: [] });
    expect(await permissionsOf(rana.accountId, "EMPLOYEE")).toContain("VIEW_SALES_REPORTS");

    const withdrawn = await setGrants(manager, rana.accountId, []);
    expect(withdrawn).toMatchObject({ ok: true, granted: [], withdrawn: ["VIEW_SALES_REPORTS"] });
    expect(await permissionsOf(rana.accountId, "EMPLOYEE")).not.toContain("VIEW_SALES_REPORTS");
  });

  it("TC-MGR-14-02 offers only the three Grant permissions and refuses the rest", async () => {
    const offered = (await delegablePermissions()).map((p) => p.code).sort();
    expect(offered).toEqual(["ADJUST_STOCK", "MANAGE_GEAR_RULES", "VIEW_SALES_REPORTS"]);

    for (const code of ["MANAGE_EMPLOYEES", "VIEW_AUDIT_LOG"]) {
      const result = await setGrants(manager, rana.accountId, [code]);
      expect(result.ok).toBe(false);
    }

    const ziad = await createAccount({ role: "EMPLOYEE", status: "DISABLED" });
    const result = await setGrants(manager, ziad.accountId, ["VIEW_SALES_REPORTS"]);
    expect(result.ok).toBe(false);
    expect(await db.select().from(staffPermission).where(eq(staffPermission.staffId, ziad.accountId))).toHaveLength(0);
  });

  it("refuses grants from an account that is not an active manager, even past the module", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    await expect(
      db
        .insert(staffPermission)
        .values({ staffId: rana.accountId, permissionCode: "ADJUST_STOCK", grantedBy: employee.accountId }),
    ).rejects.toThrow();
  });

  it("TC-MGR-15-01 logs each grant and withdrawal with the manager, the permission and the time", async () => {
    await setGrants(manager, rana.accountId, ["ADJUST_STOCK"]);
    const [grant] = await db.select().from(staffPermission).where(eq(staffPermission.staffId, rana.accountId));
    expect(grant.grantedBy).toBe(manager.accountId);
    expect(grant.grantedAt).toBeInstanceOf(Date);
    await setGrants(manager, rana.accountId, []);

    const entries = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityId, String(rana.accountId)))
      .orderBy(desc(auditLog.logId))
      .limit(2);
    expect(entries.map((e) => e.eventType)).toEqual(["PERMISSION_REVOKED", "PERMISSION_GRANTED"]);
    expect(entries.every((e) => e.accountId === manager.accountId && e.details === "Rana Khoury")).toBe(true);
    expect(entries[1].newValue).toEqual({ permission: "ADJUST_STOCK" });
  });
});

describe("the employee list", () => {
  it("lists employees with their grants and leaves customers and managers out", async () => {
    await setGrants(manager, rana.accountId, ["MANAGE_GEAR_RULES"]);
    const rows = await listEmployees();
    const row = rows.find((r) => r.accountId === rana.accountId);
    expect(row?.grants).toEqual(["MANAGE_GEAR_RULES"]);
    expect(rows.find((r) => r.accountId === manager.accountId)).toBeUndefined();

    const view = await getEmployee(rana.accountId);
    expect(view?.grants[0]).toMatchObject({ code: "MANAGE_GEAR_RULES", grantedBy: "Maya Haddad" });
    await setGrants(manager, rana.accountId, []);
  });
});
