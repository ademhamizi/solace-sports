"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { saveRule, setRuleActive } from "@/server/modules/gear-finder/rules";
import { field, type FormState } from "@/lib/form-state";

// Every action checks MANAGE_GEAR_RULES first: managers hold it by role, employees only when a
// manager grants it. Anyone else is refused with 403 and logged, even on a direct request (FR-SYS-06).
const requireRuleManager = () => requirePermission(Permission.ManageGearRules);

const whole = (value: string) => (/^\d{1,9}$/.test(value) ? Number(value) : null);
const list = (formData: FormData, name: string) => formData.getAll(name).map(String);

// The customer Gear Finder reads the rules on every request; this also drops any cached render.
const refresh = () => {
  revalidatePath("/office/gear-finder", "layout");
  revalidatePath("/gear-finder");
};

/** Add rule and edit rule share one form (FR-MGR-28). */
export async function saveRuleAction(_: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireRuleManager();
  const ruleId = whole(field(formData, "ruleId"));
  const input = {
    sportId: field(formData, "sportId"),
    experienceLevel: field(formData, "experienceLevel"),
    budgetMin: field(formData, "budgetMin"),
    budgetMax: field(formData, "budgetMax"),
    preference: field(formData, "preference"),
    productIds: list(formData, "productIds"),
    categoryIds: list(formData, "categoryIds"),
    isActive: ruleId === null ? field(formData, "isActive") === "on" : true,
  };

  const result = await saveRule(viewer, ruleId, input);
  if (!result.ok) {
    return {
      error: result.error ?? "Some details need fixing. Nothing was saved.",
      fieldErrors: result.fieldErrors,
      values: {
        ...input,
        productIds: input.productIds.join(","),
        categoryIds: input.categoryIds.join(","),
        isActive: input.isActive ? "on" : "",
      },
    };
  }

  refresh();
  redirect(`/office/gear-finder?saved=${ruleId ? "changed" : "created"}&rule=${result.ruleId}`);
}

/** The activate and deactivate buttons. Rules are never deleted. */
export async function ruleStatusAction(formData: FormData) {
  const viewer = await requireRuleManager();
  const ruleId = whole(field(formData, "ruleId"));
  if (ruleId === null) redirect("/office/gear-finder");

  const isActive = field(formData, "intent") === "activate";
  const result = await setRuleActive(viewer, ruleId, isActive);
  refresh();
  const back = field(formData, "from") === "edit" ? `/office/gear-finder/${ruleId}` : "/office/gear-finder";
  if (!result.ok) redirect(`${back}?error=${encodeURIComponent(result.error ?? "")}`);
  redirect(`${back}?saved=${isActive ? "activated" : "deactivated"}&rule=${ruleId}`);
}
