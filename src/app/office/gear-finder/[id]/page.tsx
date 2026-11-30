import { ChevronLeft, EyeOff, Power } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Notice } from "@/components/ui/notice";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { getRule, ruleFormOptions } from "@/server/modules/gear-finder/rules";
import { Pill } from "../../products/section-tabs";
import { ruleStatusAction } from "../actions";
import { RuleForm } from "../rule-form";

export const metadata: Metadata = { title: "Edit Gear Finder rule" };

const savedMessage: Record<string, string> = {
  activated: "The rule is active. Customers get its recommendations again.",
  deactivated: "The rule is inactive. Customers no longer get its recommendations.",
};

/** FR-MGR-28, edit one rule and switch it on or off. Rules are never deleted. */
export default async function EditRulePage({ params, searchParams }: PageProps<"/office/gear-finder/[id]">) {
  await requirePermission(Permission.ManageGearRules);

  const [{ id }, query] = await Promise.all([params, searchParams]);
  const ruleId = /^\d{1,9}$/.test(id) ? Number(id) : null;
  const rule = ruleId === null ? null : await getRule(ruleId);
  if (!rule) notFound();

  const options = await ruleFormOptions();
  const saved = typeof query.saved === "string" ? savedMessage[query.saved] : undefined;
  const error = typeof query.error === "string" ? query.error : undefined;

  return (
    <div className="max-w-4xl space-y-8">
      <Link
        href="/office/gear-finder"
        className="inline-flex items-center gap-1 text-sm font-medium text-mute hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden="true" /> Gear Finder rules
      </Link>

      <header className="animate-rise">
        <p className="eyebrow text-mute">Rule #{rule.ruleId}</p>
        <h1 className="display mt-3 text-5xl">Edit rule</h1>
        <p className="mt-3 flex items-center gap-2 text-mute">
          {rule.isActive ? <Pill tone="ok">Active</Pill> : <Pill tone="off">Inactive</Pill>}
          Saved changes apply to the customer Gear Finder straight away.
        </p>
      </header>

      {saved && <Notice tone="success">{saved}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      <section aria-labelledby="rule-title" className="rounded-3xl border border-line bg-chalk p-6 sm:p-8">
        <h2 id="rule-title" className="mb-6 text-xl font-bold">
          Matching and recommendations
        </h2>
        <RuleForm rule={rule} options={options} />
      </section>

      <section aria-labelledby="status-title" className="rounded-3xl border border-line bg-chalk p-6 sm:p-8">
        <h2 id="status-title" className="text-xl font-bold">
          {rule.isActive ? "Stop using this rule" : "Use this rule again"}
        </h2>
        <p className="mt-1 text-sm text-mute">
          {rule.isActive
            ? "Deactivating stops its recommendations at once. The rule stays here, so you can switch it back on."
            : "This rule is inactive, so the Gear Finder ignores it. Activate it to recommend its products again."}
        </p>
        <form action={ruleStatusAction} className="mt-5">
          <input type="hidden" name="ruleId" value={rule.ruleId} />
          <input type="hidden" name="from" value="edit" />
          <button
            name="intent"
            value={rule.isActive ? "deactivate" : "activate"}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-ink/80 px-5 text-sm font-semibold hover:bg-ink hover:text-chalk"
          >
            {rule.isActive ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Power className="size-4" aria-hidden="true" />
            )}
            {rule.isActive ? "Deactivate rule" : "Activate rule"}
          </button>
        </form>
      </section>
    </div>
  );
}
