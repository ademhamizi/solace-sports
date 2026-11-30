import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/ui/notice";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { ruleFormOptions } from "@/server/modules/gear-finder/rules";
import { RuleForm } from "../rule-form";

export const metadata: Metadata = { title: "Add Gear Finder rule" };

/** FR-MGR-28, add: sport, level and budget range are required, with at least one product or category. */
export default async function NewRulePage() {
  await requirePermission(Permission.ManageGearRules);
  const options = await ruleFormOptions();
  const ready = options.sports.some((s) => s.isActive);

  return (
    <div className="max-w-4xl space-y-8">
      <Link
        href="/office/gear-finder"
        className="inline-flex items-center gap-1 text-sm font-medium text-mute hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden="true" /> Gear Finder rules
      </Link>

      <header className="animate-rise">
        <p className="eyebrow text-mute">Sports Gear Finder</p>
        <h1 className="display mt-3 text-5xl">Add rule</h1>
        <p className="mt-3 text-mute">
          Customers who pick this sport and level, with a budget inside the range, get the products this rule links to.
        </p>
      </header>

      {ready ? (
        <section className="rounded-3xl border border-line bg-chalk p-6 sm:p-8">
          <RuleForm options={options} />
        </section>
      ) : (
        <Notice tone="info">
          A rule needs an active sport. Ask a catalogue manager to add one under Products → Sports.
        </Notice>
      )}
    </div>
  );
}
