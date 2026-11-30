import { eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ruleStatusAction, saveRuleAction } from "@/app/office/gear-finder/actions";
import EditRulePage from "@/app/office/gear-finder/[id]/page";
import NewRulePage from "@/app/office/gear-finder/new/page";
import GearRulesPage from "@/app/office/gear-finder/page";
import { startSession } from "@/server/auth/sessions";
import { db } from "@/server/db";
import {
  category,
  product,
  recommendationRule,
  ruleCategory,
  ruleProduct,
  sport,
  staffPermission,
} from "@/server/db/schema";
import { addCatalog, addProduct, type Catalog } from "@/server/db/seed/loaders";
import type { GearAnswers } from "@/server/modules/gear-finder/questionnaire";
import { questionnaireOptions, recommendedProductIds } from "@/server/modules/gear-finder/recommend";
import { getRule, listRules, type RuleInput, saveRule, setRuleActive } from "@/server/modules/gear-finder/rules";
import { auditFor, createAccount, meta } from "./helpers";

const request = vi.hoisted(() => ({ token: "" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (request.token ? { value: request.token } : undefined) }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  redirect: (url: string) => {
    throw new Error(`Redirect to ${url}`);
  },
  forbidden: () => {
    throw new Error("Forbidden");
  },
}));

// FR-MGR-28: managing the rules behind the customer Gear Finder (FR-CUS-38).
type Manager = { accountId: number; roleCode: "MANAGER" };
let manager: Manager;
let catalog: Catalog;
const p: Record<string, number> = {};

async function item(name: string, category: string, sport: string, price: string) {
  const row = await addProduct(
    { name, category, sport, price, image: "socks", variants: [["M", "Black", 5]] },
    catalog,
    `GR-${Object.keys(p).length + 1}`,
  );
  p[name] = row.productId;
}

const form = (changes: Partial<RuleInput> = {}): RuleInput => ({
  sportId: String(catalog.sportId("Hiking")),
  experienceLevel: "BEGINNER",
  budgetMin: "0",
  budgetMax: "150",
  preference: "",
  productIds: [String(p["Trail Boot"])],
  categoryIds: [],
  isActive: true,
  ...changes,
});

const hiking = (budget: number, preference: string | null = null, level: GearAnswers["level"] = "BEGINNER") => ({
  sportId: catalog.sportId("Hiking"),
  level,
  budget,
  preference,
});

function formData(values: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    for (const v of Array.isArray(value) ? value : [value]) data.append(key, v);
  }
  return data;
}

const submitRule = (values: Record<string, string | string[]>) => saveRuleAction({}, formData(values));
const submitStatus = (ruleId: number, intent: "activate" | "deactivate") =>
  ruleStatusAction(formData({ ruleId: String(ruleId), intent }));

async function signIn(accountId: number) {
  request.token = await startSession(accountId, meta);
}

function renderList(params: Record<string, string> = {}) {
  return GearRulesPage({ params: Promise.resolve({}), searchParams: Promise.resolve(params) }).then(
    renderToStaticMarkup,
  );
}

async function created(input: RuleInput, actor: { accountId: number; roleCode: "MANAGER" | "EMPLOYEE" } = manager) {
  const result = await saveRule(actor, null, input);
  if (!result.ok) throw new Error(`rule not saved: ${JSON.stringify(result)}`);
  return result.ruleId;
}

beforeAll(async () => {
  const account = await createAccount({ role: "MANAGER", fullName: "Maya Haddad" });
  manager = { accountId: account.accountId, roleCode: "MANAGER" };
  catalog = await addCatalog(["Footwear", "Bags", "Retired"], ["Hiking", "Climbing", "Rowing"]);
  await item("Trail Boot", "Footwear", "Hiking", "120.00");
  await item("Day Pack", "Bags", "Hiking", "45.00");
  await item("Summit Pack", "Bags", "Hiking", "220.00");
  await item("Old Boot", "Footwear", "Hiking", "60.00");
  await item("Chalk Bag", "Bags", "Climbing", "15.00");
  await db.update(product).set({ isActive: false }).where(eq(product.productId, p["Old Boot"]));
  await db.update(category).set({ isActive: false }).where(eq(category.name, "Retired"));
  await db.update(sport).set({ isActive: false }).where(eq(sport.name, "Rowing"));
});

beforeEach(() => {
  request.token = "";
});

describe("FR-MGR-28 add rule", () => {
  it("saves a rule with its links and audit entry, and the customer Gear Finder uses it at once", async () => {
    expect(await recommendedProductIds(hiking(130, "Waterproof", "INTERMEDIATE"))).toEqual([]);

    const ruleId = await created(
      form({
        experienceLevel: "INTERMEDIATE",
        budgetMin: "100",
        budgetMax: "250.5",
        preference: "  Waterproof  ",
        productIds: [String(p["Trail Boot"]), String(p["Trail Boot"])],
        categoryIds: [String(catalog.categoryId("Bags"))],
      }),
    );

    const rule = await getRule(ruleId);
    expect(rule).toMatchObject({
      experienceLevel: "INTERMEDIATE",
      budgetMin: "100.00",
      budgetMax: "250.50",
      preference: "Waterproof",
      isActive: true,
      productIds: [p["Trail Boot"]], // the repeat is saved once
      categoryIds: [catalog.categoryId("Bags")],
    });
    const [row] = await db.select().from(recommendationRule).where(eq(recommendationRule.ruleId, ruleId));
    expect(row.updatedBy).toBe(manager.accountId);

    // Day Pack comes from the Bags category; Summit Pack is over the $130 budget.
    expect(await recommendedProductIds(hiking(130, "waterproof", "INTERMEDIATE"))).toEqual([
      p["Day Pack"],
      p["Trail Boot"],
    ]);
    expect((await questionnaireOptions()).preferences).toContain("Waterproof");

    expect(await auditFor(manager.accountId, "GEAR_RULE_CREATED")).toMatchObject([
      { entityType: "RECOMMENDATION_RULE", entityId: String(ruleId), details: expect.stringContaining("Hiking") },
    ]);
  });

  it("can save a new rule as inactive, which recommends nothing until activated", async () => {
    const ruleId = await created(form({ experienceLevel: "ADVANCED", isActive: false }));
    expect((await getRule(ruleId))?.isActive).toBe(false);
    expect(await recommendedProductIds(hiking(130, null, "ADVANCED"))).toEqual([]);
  });

  it("explains every invalid field and saves nothing", async () => {
    const before = await db.select().from(recommendationRule);
    const result = await saveRule(manager, null, {
      sportId: "",
      experienceLevel: "EXPERT",
      budgetMin: "-5",
      budgetMax: "abc",
      preference: "x".repeat(41),
      productIds: [],
      categoryIds: [],
      isActive: true,
    });
    expect(result).toEqual({
      ok: false,
      fieldErrors: {
        sportId: "Choose a sport.",
        experienceLevel: "Choose an experience level.",
        budgetMin: "Enter the minimum budget as an amount of 0 or more, like 50 or 99.50.",
        budgetMax: "Enter the maximum budget as an amount of 0 or more, like 50 or 99.50.",
        preference: "Use at most 40 characters.",
      },
    });
    expect(await db.select().from(recommendationRule)).toHaveLength(before.length);
  });

  it("checks the budget range and that something is linked", async () => {
    expect(await saveRule(manager, null, form({ budgetMin: "200", budgetMax: "100" }))).toMatchObject({
      fieldErrors: { budgetMax: "The maximum budget must be the same as or more than the minimum." },
    });
    expect(await saveRule(manager, null, form({ budgetMin: "0", budgetMax: "0" }))).toMatchObject({
      fieldErrors: { budgetMax: "Enter a maximum budget above $0." },
    });
    expect(await saveRule(manager, null, form({ budgetMax: "12.345" }))).toMatchObject({
      fieldErrors: { budgetMax: "Enter the maximum budget as an amount of 0 or more, like 50 or 99.50." },
    });
    expect(await saveRule(manager, null, form({ budgetMax: "2000000" }))).toMatchObject({
      fieldErrors: { budgetMax: "Use a maximum budget of $1,000,000 or less." },
    });
    expect(await saveRule(manager, null, form({ productIds: [], categoryIds: [] }))).toMatchObject({
      fieldErrors: { links: "Link at least one product or category." },
    });
    expect(await saveRule(manager, null, form({ productIds: ["1; drop table"] }))).toMatchObject({
      fieldErrors: { productIds: "Choose products from the list." },
    });
  });

  it("refuses unknown, inactive and other-sport choices", async () => {
    expect(await saveRule(manager, null, form({ sportId: "999999" }))).toMatchObject({
      fieldErrors: { sportId: "Choose a sport from the list." },
    });
    expect(
      await saveRule(
        manager,
        null,
        form({
          sportId: String(catalog.sportId("Rowing")),
          productIds: [],
          categoryIds: [String(catalog.categoryId("Bags"))],
        }),
      ),
    ).toMatchObject({ fieldErrors: { sportId: "This sport is inactive. Choose an active one." } });
    expect(await saveRule(manager, null, form({ productIds: [String(p["Chalk Bag"])] }))).toMatchObject({
      fieldErrors: { productIds: "Chalk Bag belongs to another sport. Link only Hiking products." },
    });
    expect(await saveRule(manager, null, form({ productIds: [String(p["Old Boot"])] }))).toMatchObject({
      fieldErrors: { productIds: "Old Boot is inactive. Choose an active product." },
    });
    expect(await saveRule(manager, null, form({ productIds: ["999999"] }))).toMatchObject({
      fieldErrors: { productIds: expect.stringContaining("no longer exists") },
    });
    expect(await saveRule(manager, null, form({ categoryIds: [String(catalog.categoryId("Retired"))] }))).toMatchObject(
      { fieldErrors: { categoryIds: "Retired is inactive. Choose an active category." } },
    );
    expect(await saveRule(manager, null, form({ categoryIds: ["999999"] }))).toMatchObject({
      fieldErrors: { categoryIds: expect.stringContaining("no longer exists") },
    });
  });
});

describe("FR-MGR-28 edit rule", () => {
  it("replaces the rule's fields and links, and the next recommendation follows the change", async () => {
    const climbing = String(catalog.sportId("Climbing"));
    const ruleId = await created(
      form({ sportId: climbing, budgetMax: "50", preference: "Grip", productIds: [String(p["Chalk Bag"])] }),
    );
    const climb = { sportId: catalog.sportId("Climbing"), level: "BEGINNER" as const, preference: "Grip" };
    expect(await recommendedProductIds({ ...climb, budget: 20 })).toEqual([p["Chalk Bag"]]);

    const result = await saveRule(
      manager,
      ruleId,
      form({ budgetMin: "10", budgetMax: "300", preference: "Comfort", productIds: [String(p["Summit Pack"])] }),
    );
    expect(result).toEqual({ ok: true, ruleId });
    expect(await getRule(ruleId)).toMatchObject({
      sportId: catalog.sportId("Hiking"),
      budgetMin: "10.00",
      budgetMax: "300.00",
      preference: "Comfort",
      productIds: [p["Summit Pack"]],
      categoryIds: [],
    });

    expect(await recommendedProductIds({ ...climb, budget: 20 })).toEqual([]);
    expect(await recommendedProductIds(hiking(250, "comfort"))).toContain(p["Summit Pack"]);

    const [entry] = await auditFor(manager.accountId, "GEAR_RULE_CHANGED");
    expect(entry).toMatchObject({ entityId: String(ruleId), details: `Gear rule #${ruleId}` });
    expect((entry.oldValue as { rule: string }).rule).toContain("Climbing");
    expect((entry.newValue as { rule: string }).rule).toContain("Comfort");
  });

  it("keeps a link whose product was deactivated since, so an unrelated edit still saves", async () => {
    const ruleId = await created(form({ productIds: [String(p["Day Pack"])], preference: "Light" }));
    await db.update(product).set({ isActive: false }).where(eq(product.productId, p["Day Pack"]));
    try {
      expect(
        await saveRule(manager, ruleId, form({ productIds: [String(p["Day Pack"])], preference: "Ultralight" })),
      ).toEqual({ ok: true, ruleId });
      // A customer still never sees the inactive product.
      expect(await recommendedProductIds(hiking(100, "Ultralight"))).not.toContain(p["Day Pack"]);
    } finally {
      await db.update(product).set({ isActive: true }).where(eq(product.productId, p["Day Pack"]));
    }
  });

  it("validates edits like new rules and reports a missing rule", async () => {
    const ruleId = await created(form({ preference: "Validated" }));
    expect(await saveRule(manager, ruleId, form({ budgetMin: "90", budgetMax: "10" }))).toMatchObject({ ok: false });
    expect((await getRule(ruleId))?.budgetMax).toBe("150.00");
    expect(await saveRule(manager, 999999, form())).toEqual({ ok: false, error: "We could not find that rule." });
  });
});

describe("FR-MGR-28 activate and deactivate", () => {
  it("stops and restarts recommendations without deleting the rule or its links", async () => {
    const ruleId = await created(form({ preference: "Switchable", productIds: [String(p["Trail Boot"])] }));
    const answers = hiking(130, "Switchable");
    expect(await recommendedProductIds(answers)).toContain(p["Trail Boot"]);

    expect(await setRuleActive(manager, ruleId, false)).toEqual({ ok: true });
    expect(await recommendedProductIds(answers)).not.toContain(p["Trail Boot"]);
    expect(await getRule(ruleId)).toMatchObject({ isActive: false, productIds: [p["Trail Boot"]] });
    expect(await db.select().from(ruleProduct).where(eq(ruleProduct.ruleId, ruleId))).toHaveLength(1);
    expect((await questionnaireOptions()).preferences).not.toContain("Switchable");

    expect(await setRuleActive(manager, ruleId, true)).toEqual({ ok: true });
    expect(await recommendedProductIds(answers)).toContain(p["Trail Boot"]);

    const entries = (await auditFor(manager.accountId, "GEAR_RULE_STATUS_CHANGED")).filter(
      (e) => e.entityId === String(ruleId),
    );
    expect(entries).toMatchObject([
      { oldValue: { status: "INACTIVE" }, newValue: { status: "ACTIVE" } },
      { oldValue: { status: "ACTIVE" }, newValue: { status: "INACTIVE" } },
    ]);
  });

  it("logs nothing when the status does not change and reports a missing rule", async () => {
    const ruleId = await created(form({ preference: "Twice" }));
    const before = (await auditFor(manager.accountId, "GEAR_RULE_STATUS_CHANGED")).length;
    expect(await setRuleActive(manager, ruleId, true)).toEqual({ ok: true });
    expect(await auditFor(manager.accountId, "GEAR_RULE_STATUS_CHANGED")).toHaveLength(before);
    expect(await setRuleActive(manager, 999999, false)).toEqual({ ok: false, error: "We could not find that rule." });
  });

  it("lists active and inactive rules with filters", async () => {
    const active = await created(form({ preference: "Listed on" }));
    const inactive = await created(form({ preference: "Listed off", isActive: false }));
    const ids = (rows: { ruleId: number }[]) => rows.map((r) => r.ruleId);
    expect(ids(await listRules())).toEqual(expect.arrayContaining([active, inactive]));
    expect(ids(await listRules({ status: "active" }))).toContain(active);
    expect(ids(await listRules({ status: "active" }))).not.toContain(inactive);
    expect(ids(await listRules({ status: "inactive" }))).toContain(inactive);
    expect(ids(await listRules({ sportId: catalog.sportId("Climbing") }))).not.toContain(active);
    const [row] = (await listRules()).filter((r) => r.ruleId === active);
    expect(row).toMatchObject({ sport: "Hiking", updatedBy: "Maya Haddad", products: [{ name: "Trail Boot" }] });
  });
});

describe("FR-MGR-28 permissions and the office actions", () => {
  it("lets a manager add, edit and deactivate through the actions", async () => {
    await signIn(manager.accountId);
    expect(await renderList()).toContain("Recommendation rules");

    const fields = {
      sportId: String(catalog.sportId("Hiking")),
      experienceLevel: "BEGINNER",
      budgetMin: "0",
      budgetMax: "99",
      preference: "From the form",
      productIds: [String(p["Trail Boot"]), String(p["Day Pack"])],
      isActive: "on",
    };
    await expect(submitRule(fields)).rejects.toThrow(/Redirect to \/office\/gear-finder\?saved=created&rule=\d+/);
    const [rule] = (await listRules()).filter((r) => r.preference === "From the form");
    expect(rule.products.map((x) => x.name)).toEqual(["Day Pack", "Trail Boot"]);

    // A refused save hands back the typed values, including the ticked boxes.
    expect(await submitRule({ ...fields, ruleId: String(rule.ruleId), budgetMax: "x" })).toMatchObject({
      fieldErrors: { budgetMax: expect.any(String) },
      values: { budgetMax: "x", productIds: `${p["Trail Boot"]},${p["Day Pack"]}` },
    });

    await expect(submitRule({ ...fields, ruleId: String(rule.ruleId), budgetMax: "120" })).rejects.toThrow(
      `Redirect to /office/gear-finder?saved=changed&rule=${rule.ruleId}`,
    );
    expect((await getRule(rule.ruleId))?.budgetMax).toBe("120.00");

    await expect(submitStatus(rule.ruleId, "deactivate")).rejects.toThrow("saved=deactivated");
    expect((await getRule(rule.ruleId))?.isActive).toBe(false);
    expect(await renderList({ status: "inactive" })).toContain("From the form");
  });

  it("renders the add and edit forms with the rule's sport products ticked", async () => {
    const ruleId = await created(form({ preference: "Rendered", productIds: [String(p["Trail Boot"])] }));
    await signIn(manager.accountId);

    expect(renderToStaticMarkup(await NewRulePage())).toContain("Add rule");
    const html = renderToStaticMarkup(
      await EditRulePage({ params: Promise.resolve({ id: String(ruleId) }), searchParams: Promise.resolve({}) }),
    );
    expect(html).toContain(`Rule #${ruleId}`);
    expect(html).toContain('value="Rendered"');
    expect(html).toContain("Trail Boot");
    expect(html).not.toContain("Chalk Bag"); // another sport's product is not offered
    expect(html).not.toContain("Old Boot"); // nor an inactive one
    expect(html).toContain("Deactivate rule");
    expect(html).not.toMatch(/delete/i);
  });

  it("refuses an employee without MANAGE_GEAR_RULES, logs it, and changes nothing", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    const ruleId = await created(form({ preference: "Protected" }));
    await signIn(employee.accountId);

    await expect(renderList()).rejects.toThrow("Forbidden");
    await expect(
      submitRule({
        sportId: String(catalog.sportId("Hiking")),
        experienceLevel: "BEGINNER",
        budgetMin: "0",
        budgetMax: "10",
        productIds: [String(p["Trail Boot"])],
      }),
    ).rejects.toThrow("Forbidden");
    await expect(submitStatus(ruleId, "deactivate")).rejects.toThrow("Forbidden");

    expect((await getRule(ruleId))?.isActive).toBe(true);
    expect(await auditFor(employee.accountId, "ACCESS_DENIED")).toMatchObject([
      { details: "MANAGE_GEAR_RULES" },
      { details: "MANAGE_GEAR_RULES" },
      { details: "MANAGE_GEAR_RULES" },
    ]);
  });

  it("lets an employee granted MANAGE_GEAR_RULES manage rules, attributed to them", async () => {
    const employee = await createAccount({ role: "EMPLOYEE", fullName: "Rana Khoury" });
    await db
      .insert(staffPermission)
      .values({ staffId: employee.accountId, grantedBy: manager.accountId, permissionCode: "MANAGE_GEAR_RULES" });
    await signIn(employee.accountId);

    expect(await renderList()).toContain("Add rule");
    await expect(
      submitRule({
        sportId: String(catalog.sportId("Hiking")),
        experienceLevel: "ADVANCED",
        budgetMin: "0",
        budgetMax: "500",
        preference: "Granted",
        categoryIds: [String(catalog.categoryId("Bags"))],
        isActive: "on",
      }),
    ).rejects.toThrow("saved=created");
    const [rule] = (await listRules()).filter((r) => r.preference === "Granted");
    expect(rule).toMatchObject({ updatedBy: "Rana Khoury", isActive: true });
    expect(await db.select().from(ruleCategory).where(eq(ruleCategory.ruleId, rule.ruleId))).toHaveLength(1);

    await expect(submitStatus(rule.ruleId, "deactivate")).rejects.toThrow("saved=deactivated");
    expect(await auditFor(employee.accountId, "GEAR_RULE_CREATED")).toHaveLength(1);
    expect(await auditFor(employee.accountId, "GEAR_RULE_STATUS_CHANGED")).toHaveLength(1);
  });

  it("refuses customers and sends guests to sign in", async () => {
    const customer = await createAccount({ role: "CUSTOMER" });
    await signIn(customer.accountId);
    await expect(submitStatus(1, "deactivate")).rejects.toThrow("Forbidden");
    expect(await auditFor(customer.accountId, "ACCESS_DENIED")).toMatchObject([{ details: "MANAGE_GEAR_RULES" }]);

    request.token = "";
    await expect(submitStatus(1, "deactivate")).rejects.toThrow("Redirect to /login");
  });
});
