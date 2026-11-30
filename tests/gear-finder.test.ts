import { eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addToCartAction } from "@/app/(store)/cart/actions";
import GearFinderPage from "@/app/(store)/gear-finder/page";
import { startSession } from "@/server/auth/sessions";
import { db } from "@/server/db";
import {
  category,
  product,
  productVariant,
  recommendationRule,
  ruleCategory,
  ruleProduct,
  sport,
} from "@/server/db/schema";
import { addCatalog, addProduct, type Catalog, type ProductRow } from "@/server/db/seed/loaders";
import { getCart } from "@/server/modules/cart/cart";
import { type GearAnswers, readAnswers } from "@/server/modules/gear-finder/questionnaire";
import { questionnaireOptions, recommend, recommendedProductIds } from "@/server/modules/gear-finder/recommend";
import { createAccount, meta } from "./helpers";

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

// The Phase III Gear Finder fixture (TC-CUS-38-01): rule R1 = Running + Beginner + Cushioning selects
// Cloud Run Shoes ($85) and Run Comfort Socks ($12). Other sports cover the remaining cases.
let catalog: Catalog;
const products = new Map<string, ProductRow>();

type Level = GearAnswers["level"];
type RuleInput = {
  sport: string;
  level: Level;
  budget: [string, string];
  preference?: string | null;
  products?: string[];
  categories?: string[];
  isActive?: boolean;
};

async function createRule(rule: RuleInput) {
  const [created] = await db
    .insert(recommendationRule)
    .values({
      sportId: catalog.sportId(rule.sport),
      experienceLevel: rule.level,
      budgetMin: rule.budget[0],
      budgetMax: rule.budget[1],
      preference: rule.preference ?? null,
      isActive: rule.isActive ?? true,
    })
    .returning({ ruleId: recommendationRule.ruleId });
  for (const name of rule.products ?? []) {
    await db.insert(ruleProduct).values({ ruleId: created.ruleId, productId: products.get(name)!.productId });
  }
  for (const name of rule.categories ?? []) {
    await db.insert(ruleCategory).values({ ruleId: created.ruleId, categoryId: catalog.categoryId(name) });
  }
  return created.ruleId;
}

async function addItem(name: string, categoryName: string, sportName: string, price: string, variants = 1) {
  const row = await addProduct(
    {
      name,
      category: categoryName,
      sport: sportName,
      price,
      image: "socks",
      variants: Array.from({ length: variants }, (_, i) => [String(40 + i), "Black", 5] as [string, string, number]),
    },
    catalog,
    `GF-${products.size + 1}`,
  );
  products.set(name, row);
  return row;
}

const answers = (sportName: string, level: Level, budget: number, preference: string | null = null): GearAnswers => ({
  sportId: catalog.sportId(sportName),
  level,
  budget,
  preference,
});

/** Product names, in the order the Gear Finder returns them. */
async function names(input: GearAnswers) {
  const byId = new Map([...products].map(([name, row]) => [row.productId, name]));
  return (await recommendedProductIds(input)).map((id) => byId.get(id));
}

function render(params: Record<string, string>) {
  return GearFinderPage({ params: Promise.resolve({}), searchParams: Promise.resolve(params) }).then(
    renderToStaticMarkup,
  );
}

beforeAll(async () => {
  catalog = await addCatalog(
    ["Footwear", "Accessories", "Equipment", "Clothing", "Retired"],
    ["Running", "Yoga", "Tennis", "Football", "Cricket", "Swimming"],
  );

  // Running: rule R1 from Phase III, plus an Intermediate rule with no preference.
  const shoes = await addProduct(
    {
      name: "Cloud Run Shoes",
      category: "Footwear",
      sport: "Running",
      price: "85.00",
      image: "running-shoe",
      variants: [
        ["42", "Blue", 5],
        ["44", "Blue", 0],
      ],
    },
    catalog,
    "CRS",
  );
  products.set("Cloud Run Shoes", shoes);
  await addItem("Run Comfort Socks", "Accessories", "Running", "12.00");
  await addItem("Trail Blazer", "Footwear", "Running", "140.00");
  await createRule({
    sport: "Running",
    level: "BEGINNER",
    budget: ["0.00", "200.00"],
    preference: "Cushioning",
    products: ["Cloud Run Shoes", "Run Comfort Socks"],
  });
  await createRule({
    sport: "Running",
    level: "INTERMEDIATE",
    budget: ["100.00", "300.00"],
    products: ["Trail Blazer"],
  });

  // Yoga: equal prices to test the tie-breaks. No Yoga product costs $5 or less (TC-CUS-40-01).
  await addItem("Yoga Mat", "Equipment", "Yoga", "10.00");
  await addItem("beta Band", "Equipment", "Yoga", "20.00");
  await addItem("Alpha Band", "Equipment", "Yoga", "20.00");
  await createRule({
    sport: "Yoga",
    level: "BEGINNER",
    budget: ["0.00", "100.00"],
    preference: "comfort ",
    products: ["beta Band", "Alpha Band", "Yoga Mat"],
  });

  // Tennis: category-linked rules and overlapping rules.
  await addItem("Ace Racket", "Equipment", "Tennis", "60.00");
  await addItem("Tour Balls", "Equipment", "Tennis", "9.00");
  await addItem("Court Shoe", "Footwear", "Tennis", "90.00");
  await addItem("Pro Racket", "Equipment", "Tennis", "250.00");
  await addItem("Match Ball", "Equipment", "Football", "30.00");
  await createRule({ sport: "Tennis", level: "BEGINNER", budget: ["0.00", "500.00"], categories: ["Equipment"] });
  await createRule({ sport: "Tennis", level: "ADVANCED", budget: ["0.00", "500.00"], products: ["Ace Racket"] });
  await createRule({
    sport: "Tennis",
    level: "ADVANCED",
    budget: ["50.00", "500.00"],
    products: ["Ace Racket", "Court Shoe"],
    categories: ["Equipment"],
  });

  // Football: one product per reason a customer must not see it.
  await addItem("Shin Guards", "Equipment", "Football", "20.00");
  await addItem("Old Boots", "Footwear", "Football", "50.00");
  await addItem("Retired Gloves", "Retired", "Football", "25.00");
  await addItem("Cricket Bat", "Equipment", "Cricket", "40.00");
  await addItem("Hidden Sizes Jersey", "Clothing", "Football", "35.00", 2);
  await db.update(product).set({ isActive: false }).where(eq(product.name, "Old Boots"));
  await db.update(category).set({ isActive: false }).where(eq(category.name, "Retired"));
  await db.update(sport).set({ isActive: false }).where(eq(sport.name, "Cricket"));
  await db
    .update(productVariant)
    .set({ isActive: false })
    .where(eq(productVariant.productId, products.get("Hidden Sizes Jersey")!.productId));
  await createRule({
    sport: "Football",
    level: "BEGINNER",
    budget: ["0.00", "200.00"],
    preference: "Protection",
    products: ["Shin Guards", "Old Boots", "Retired Gloves", "Cricket Bat", "Hidden Sizes Jersey"],
  });
  await createRule({
    sport: "Football",
    level: "ADVANCED",
    budget: ["0.00", "200.00"],
    preference: "Inactive rule pick",
    products: ["Shin Guards"],
    isActive: false,
  });
  await createRule({
    sport: "Cricket",
    level: "BEGINNER",
    budget: ["0.00", "200.00"],
    preference: "Inactive sport pick",
    products: ["Cricket Bat"],
  });
});

beforeEach(() => {
  request.token = "";
});

describe("FR-CUS-37 questionnaire", () => {
  it("offers the active sports of Shop by Sport and the preferences of active rules, plus No preference", async () => {
    const options = await questionnaireOptions();
    expect(options.sports.map((s) => s.name)).toEqual(["Football", "Running", "Swimming", "Tennis", "Yoga"]);
    // "comfort " is trimmed; inactive rules and rules of inactive sports add nothing.
    expect(options.preferences).toEqual(["comfort", "Cushioning", "Protection"]);
  });

  it("TC-CUS-37-01 asks all four questions as a guest, without a login request", async () => {
    const html = await render({});
    expect(html).toContain("Which sport?");
    expect(html).toContain("Your experience level?");
    expect(html).toContain("Your budget per item?");
    expect(html).toContain("What matters most to you?");
    expect(html).toContain(">No preference<");
    expect(html).toContain(">Running<");
    expect(html).not.toContain(">Cricket<");
  });

  it("reads valid answers from the address bar", () => {
    const state = readAnswers({ sport: "7", level: "beginner", budget: "99.50", preference: " Cushioning " }, [7]);
    expect(state).toMatchObject({
      submitted: true,
      errors: {},
      answers: { sportId: 7, level: "BEGINNER", budget: 99.5, preference: "Cushioning" },
    });
    expect(readAnswers({ sport: "7", level: "ADVANCED", budget: "10", preference: "" }, [7]).answers?.preference).toBe(
      null,
    );
  });

  it("explains each wrong answer and recommends nothing", () => {
    const state = readAnswers({ sport: "99", level: "EXPERT", budget: "cheap" }, [7]);
    expect(state.submitted).toBe(true);
    expect(state.answers).toBeNull();
    expect(state.errors).toEqual({
      sport: "Choose a sport.",
      level: "Choose your experience level.",
      budget: "Enter your budget as an amount, like 100 or 99.50.",
    });
    expect(readAnswers({ sport: "7", level: "BEGINNER", budget: "0" }, [7]).errors.budget).toBe(
      "Enter a budget above $0.",
    );
    expect(readAnswers({ sport: "7", level: "BEGINNER", budget: "-5" }, [7]).errors.budget).toBeDefined();
  });

  it("opens an empty form at first and a filled-in form when changing the answers", () => {
    expect(readAnswers({}, [7])).toMatchObject({ submitted: false, answers: null });
    const editing = readAnswers({ edit: "1", sport: "7", level: "BEGINNER", budget: "100" }, [7]);
    expect(editing).toMatchObject({ submitted: false, answers: null, errors: {} });
    expect(editing.values).toMatchObject({ sport: "7", level: "BEGINNER", budget: "100" });
  });

  it("shows the questionnaire again with messages when the answers are wrong", async () => {
    const html = await render({ sport: "", level: "BEGINNER", budget: "abc" });
    expect(html).toContain("Some answers need fixing");
    expect(html).toContain("Choose a sport.");
    expect(html).toContain("Enter your budget as an amount");
  });
});

describe("FR-CUS-38 rule matching", () => {
  it("TC-CUS-38-01 returns exactly the products of the matching rule, the same way every time", async () => {
    const input = answers("Running", "BEGINNER", 100, "Cushioning");
    const first = await names(input);
    expect(first).toEqual(["Run Comfort Socks", "Cloud Run Shoes"]);
    expect(await names(input)).toEqual(first);
    expect(await names(input)).toEqual(first);
  });

  it("TC-CUS-38-02 leaves out products priced above the budget", async () => {
    expect(await names(answers("Running", "BEGINNER", 50, "Cushioning"))).toEqual(["Run Comfort Socks"]);
    // A product priced exactly at the budget is kept.
    expect(await names(answers("Running", "BEGINNER", 85, "Cushioning"))).toEqual([
      "Run Comfort Socks",
      "Cloud Run Shoes",
    ]);
  });

  it("needs the same sport and level", async () => {
    expect(await names(answers("Running", "ADVANCED", 100, "Cushioning"))).toEqual([]);
    expect(await names(answers("Swimming", "BEGINNER", 100, "Cushioning"))).toEqual([]);
  });

  it("needs a rule whose budget range covers the budget, ends included", async () => {
    // R1 covers $0 to $200, so $250 matches no rule even though the products are cheaper.
    expect(await names(answers("Running", "BEGINNER", 250, "Cushioning"))).toEqual([]);
    expect(await names(answers("Running", "BEGINNER", 200, "Cushioning"))).toEqual([
      "Run Comfort Socks",
      "Cloud Run Shoes",
    ]);
    // The Intermediate rule starts at $100.
    expect(await names(answers("Running", "INTERMEDIATE", 99.99))).toEqual([]);
    expect(await names(answers("Running", "INTERMEDIATE", 150))).toEqual(["Trail Blazer"]);
  });

  it("matches preferences ignoring case and spaces; No preference accepts every rule", async () => {
    expect(await names(answers("Running", "BEGINNER", 100, "Speed"))).toEqual([]);
    expect(await names(answers("Running", "BEGINNER", 100, "cushioning"))).toEqual([
      "Run Comfort Socks",
      "Cloud Run Shoes",
    ]);
    expect(await names(answers("Running", "BEGINNER", 100, null))).toEqual(["Run Comfort Socks", "Cloud Run Shoes"]);
    expect(await names(answers("Yoga", "BEGINNER", 50, "Comfort"))).toEqual(["Yoga Mat", "Alpha Band", "beta Band"]);
  });

  it("applies a rule without a preference whatever preference is chosen", async () => {
    expect(await names(answers("Running", "INTERMEDIATE", 150, "Cushioning"))).toEqual(["Trail Blazer"]);
  });

  it("sorts by price, then by name ignoring case, then by id", async () => {
    expect(await names(answers("Yoga", "BEGINNER", 50))).toEqual(["Yoga Mat", "Alpha Band", "beta Band"]);
  });

  it("includes the products of a linked category, but only in the rule's sport", async () => {
    // Equipment links Ace Racket, Tour Balls and Pro Racket. Match Ball is Football Equipment. Court Shoe is Footwear.
    expect(await names(answers("Tennis", "BEGINNER", 300))).toEqual(["Tour Balls", "Ace Racket", "Pro Racket"]);
    expect(await names(answers("Tennis", "BEGINNER", 100))).toEqual(["Tour Balls", "Ace Racket"]);
  });

  it("lists a product once when several rules and a category link all pick it", async () => {
    const result = await names(answers("Tennis", "ADVANCED", 100));
    expect(result).toEqual(["Tour Balls", "Ace Racket", "Court Shoe"]);
    expect(new Set(result).size).toBe(result.length);
  });

  it("leaves out inactive products, categories, sports and products without an active size", async () => {
    expect(await names(answers("Football", "BEGINNER", 100, "Protection"))).toEqual(["Shin Guards"]);
  });

  it("ignores inactive rules and rules of an inactive sport", async () => {
    expect(await names(answers("Football", "ADVANCED", 100, "Inactive rule pick"))).toEqual([]);
    expect(await names(answers("Cricket", "BEGINNER", 100))).toEqual([]);
  });

  it("follows rule changes at once, with no code change (NFR-08)", async () => {
    await addItem("Ace Pro Racket", "Equipment", "Swimming", "60.00");
    expect(await names(answers("Swimming", "BEGINNER", 80))).toEqual([]);
    const ruleId = await createRule({
      sport: "Swimming",
      level: "BEGINNER",
      budget: ["0.00", "100.00"],
      products: ["Ace Pro Racket"],
    });
    expect(await names(answers("Swimming", "BEGINNER", 80))).toEqual(["Ace Pro Racket"]);
    await db.update(recommendationRule).set({ isActive: false }).where(eq(recommendationRule.ruleId, ruleId));
    expect(await names(answers("Swimming", "BEGINNER", 80))).toEqual([]);
  });
});

describe("FR-CUS-39 to 41 results", () => {
  const r1 = () => ({
    sport: String(catalog.sportId("Running")),
    level: "BEGINNER",
    budget: "100",
    preference: "Cushioning",
  });

  it("returns each product with its photo, price and active sizes for the cart", async () => {
    const [socks, shoes] = await recommend(answers("Running", "BEGINNER", 100, "Cushioning"));
    expect(socks).toMatchObject({ name: "Run Comfort Socks", price: "12.00", imageUrl: "/products/socks.jpg" });
    expect(shoes.variants.map((v) => [v.size, v.stock])).toEqual([
      ["42", 5],
      ["44", 0],
    ]);
  });

  it("TC-CUS-39-01 shows name, image and price, linking to the product page", async () => {
    const html = await render(r1());
    const shoes = products.get("Cloud Run Shoes")!.productId;
    expect(html).toContain("2 recommendations");
    expect(html).toContain("Cloud Run Shoes");
    expect(html).toContain("$85.00");
    expect(html).toContain('src="/products/running-shoe.jpg"');
    expect(html).toContain(`href="/shop/${shoes}"`);
    expect(html.indexOf("Run Comfort Socks")).toBeLessThan(html.indexOf("Cloud Run Shoes"));
  });

  it("TC-CUS-40-01 says nothing matches and offers to change the answers", async () => {
    const html = await render({
      sport: String(catalog.sportId("Yoga")),
      level: "ADVANCED",
      budget: "5",
      preference: "Eco-friendly",
    });
    expect(html).toContain("No products match your answers");
    expect(html).toContain(`href="/gear-finder?edit=1&amp;sport=${catalog.sportId("Yoga")}&amp;level=ADVANCED`);

    const again = await render({ edit: "1", sport: String(catalog.sportId("Yoga")), level: "ADVANCED", budget: "5" });
    expect(again).toContain("Which sport?");
    expect(again).not.toContain("No products match");
  });

  it("TC-CUS-41-02 lets a guest see results and asks them to sign in before adding to the cart", async () => {
    const html = await render(r1());
    expect(html).toContain("Sign in to add to cart");
    const back = encodeURIComponent(
      `/gear-finder?sport=${catalog.sportId("Running")}&level=BEGINNER&budget=100&preference=Cushioning`,
    );
    expect(html).toContain(`/login?next=${back}`);

    const form = new FormData();
    form.set("productId", String(products.get("Run Comfort Socks")!.productId));
    form.set("variantId", String(products.get("Run Comfort Socks")!.variants[0].variantId));
    form.set("quantity", "1");
    await expect(addToCartAction({}, form)).rejects.toThrow("Redirect to /login");
  });

  it("TC-CUS-41-01 lets a customer add an in-stock size from the results and refuses an out-of-stock one", async () => {
    const shopper = await createAccount();
    request.token = await startSession(shopper.accountId, meta);

    const html = await render(r1());
    expect(html).toContain("Add to cart");
    expect(html).not.toContain("Sign in to add to cart");

    const shoes = products.get("Cloud Run Shoes")!;
    const submit = (size: string) => {
      const form = new FormData();
      form.set("productId", String(shoes.productId));
      form.set("variantId", String(shoes.variants.find((v) => v.size === size)!.variantId));
      form.set("quantity", "1");
      return addToCartAction({}, form);
    };

    expect(await submit("44")).toEqual({ error: "This size and colour is out of stock." });
    expect(await submit("42")).toMatchObject({ notice: "Added to your cart." });
    const cartNow = await getCart(shopper.accountId);
    expect(cartNow.items.map((item) => [item.name, item.size, item.quantity])).toEqual([["Cloud Run Shoes", "42", 1]]);
  });

  it("shows staff the results without letting them shop", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    request.token = await startSession(employee.accountId, meta);
    const html = await render(r1());
    expect(html).toContain("Cloud Run Shoes");
    expect(html).toContain("You are signed in with a staff account");
  });
});
