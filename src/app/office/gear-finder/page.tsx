import { EyeOff, Pencil, Plus, Power } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { ButtonLink } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { cx } from "@/lib/cx";
import { formatPrice } from "@/lib/money";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { levelLabels } from "@/server/modules/gear-finder/questionnaire";
import { listRules, ruleFormOptions, ruleStatuses } from "@/server/modules/gear-finder/rules";
import { Pill } from "../products/section-tabs";
import { ruleStatusAction } from "./actions";

export const metadata: Metadata = { title: "Gear Finder rules" };

const filtersSchema = z.object({
  status: z.enum(ruleStatuses).optional().catch(undefined),
  sport: z.coerce.number().int().positive().optional().catch(undefined),
  saved: z.string().max(20).optional().catch(undefined),
  rule: z.coerce.number().int().positive().optional().catch(undefined),
  error: z.string().max(200).optional().catch(undefined),
});

const statusLabels = { all: "All", active: "Active", inactive: "Inactive" } as const;

const savedMessage: Record<string, string> = {
  created: "Rule added. The Gear Finder uses it from now on.",
  changed: "Changes saved. The Gear Finder already uses them.",
  activated: "The rule is active. Customers get its recommendations again.",
  deactivated: "The rule is inactive. Customers no longer get its recommendations; it stays here to switch back on.",
};

/** FR-MGR-28: the recommendation rules behind the customer Gear Finder, active and inactive. */
export default async function GearRulesPage({ searchParams }: PageProps<"/office/gear-finder">) {
  await requirePermission(Permission.ManageGearRules);

  const filters = filtersSchema.parse(await searchParams);
  const status = filters.status ?? "all";
  const [rows, options] = await Promise.all([listRules({ status, sportId: filters.sport }), ruleFormOptions()]);
  const filtered = Boolean(filters.sport || status !== "all");
  const saved = filters.saved ? savedMessage[filters.saved] : undefined;

  const hrefFor = (next: string) => {
    const params = new URLSearchParams();
    if (filters.sport) params.set("sport", String(filters.sport));
    if (next !== "all") params.set("status", next);
    const query = params.toString();
    return query ? `/office/gear-finder?${query}` : "/office/gear-finder";
  };

  return (
    <div className="max-w-6xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 animate-rise">
        <div>
          <p className="eyebrow text-mute">Sports Gear Finder</p>
          <h1 className="display mt-3 text-5xl sm:text-6xl">Recommendation rules</h1>
          <p className="mt-3 max-w-xl text-mute">
            Each rule matches a sport, a level, a budget range and an optional preference, and recommends the products
            and categories it links to. Changes apply to the customer Gear Finder straight away.
          </p>
        </div>
        <ButtonLink href="/office/gear-finder/new" variant="ink">
          <Plus className="size-4" aria-hidden="true" /> Add rule
        </ButtonLink>
      </header>

      {saved && <Notice tone="success">{saved}</Notice>}
      {filters.error && <Notice tone="error">{filters.error}</Notice>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filter by status" className="flex gap-1 text-sm">
          {ruleStatuses.map((value) => (
            <Link
              key={value}
              href={hrefFor(value)}
              aria-current={status === value ? "true" : undefined}
              className={cx(
                "rounded-full px-3.5 py-1.5 font-medium",
                status === value ? "bg-ink text-chalk" : "text-mute hover:bg-chalk hover:text-ink",
              )}
            >
              {statusLabels[value]}
            </Link>
          ))}
        </nav>
        <form className="flex items-center gap-2">
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          <label>
            <span className="sr-only">Sport</span>
            <select name="sport" defaultValue={filters.sport ?? ""} className={cx(inputClass, "h-10 w-44")}>
              <option value="">Any sport</option>
              {options.sports.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {!s.isActive && " (inactive)"}
                </option>
              ))}
            </select>
          </label>
          <button className="h-10 rounded-xl bg-ink px-4 text-sm font-semibold text-chalk hover:bg-ink-3">Show</button>
        </form>
      </div>

      <p className="text-sm text-mute" role="status">
        {rows.length} rule{rows.length === 1 ? "" : "s"}
        {filtered && (
          <>
            {" · "}
            <Link href="/office/gear-finder" className="font-medium text-ink underline underline-offset-4">
              Clear filters
            </Link>
          </>
        )}
      </p>

      {rows.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line px-6 py-12 text-center">
          <p className="font-semibold">No rules found.</p>
          <p className="mt-1 text-sm text-mute">
            {filtered
              ? "Try another filter."
              : "Add the first rule. Until then, the Gear Finder has nothing to recommend."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-line bg-chalk">
          <table className="w-full min-w-[56rem] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-mute">
                <th scope="col" className="px-5 py-3 font-medium">
                  Sport · Level
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  Budget
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  Preference
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  Recommends
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  Status
                </th>
                <th scope="col" className="px-5 py-3 text-right font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr
                  key={row.ruleId}
                  className={cx(
                    "align-top hover:bg-paper/60",
                    !row.isActive && "text-mute",
                    row.ruleId === filters.rule && "bg-lime-soft",
                  )}
                >
                  <td className="px-5 py-3">
                    <Link href={`/office/gear-finder/${row.ruleId}`} className="font-semibold text-ink hover:underline">
                      {row.sport}
                      {!row.sportActive && " (inactive sport)"}
                    </Link>
                    <span className="block text-xs text-mute">
                      {levelLabels[row.experienceLevel]} · rule #{row.ruleId}
                    </span>
                  </td>
                  <td className="px-3 py-3 font-mono whitespace-nowrap">
                    {formatPrice(row.budgetMin)} – {formatPrice(row.budgetMax)}
                  </td>
                  <td className="px-3 py-3">{row.preference ?? <span className="text-mute">Any</span>}</td>
                  <td className="max-w-sm px-3 py-3">
                    {row.products.length > 0 && (
                      <p>
                        {row.products.map((p, i) => (
                          <span key={p.name + i} className={cx(!p.isActive && "text-fog line-through")}>
                            {i > 0 && ", "}
                            {p.name}
                          </span>
                        ))}
                      </p>
                    )}
                    {row.categories.length > 0 && (
                      <p className="text-xs text-mute">
                        Categories:{" "}
                        {row.categories.map((c, i) => (
                          <span key={c.name + i} className={cx(!c.isActive && "text-fog line-through")}>
                            {i > 0 && ", "}
                            {c.name}
                          </span>
                        ))}
                      </p>
                    )}
                    {row.updatedBy && <p className="mt-1 text-xs text-fog">Last changed by {row.updatedBy}</p>}
                  </td>
                  <td className="px-3 py-3">
                    {row.isActive ? <Pill tone="ok">Active</Pill> : <Pill tone="off">Inactive</Pill>}
                  </td>
                  <td className="px-5 py-2">
                    <form action={ruleStatusAction} className="flex justify-end gap-1">
                      <input type="hidden" name="ruleId" value={row.ruleId} />
                      <Link
                        href={`/office/gear-finder/${row.ruleId}`}
                        className="flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium hover:bg-paper"
                        aria-label={`Edit rule #${row.ruleId}`}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" /> Edit
                      </Link>
                      <button
                        name="intent"
                        value={row.isActive ? "deactivate" : "activate"}
                        className="flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium text-mute hover:bg-paper hover:text-ink"
                        aria-label={`${row.isActive ? "Deactivate" : "Activate"} rule #${row.ruleId}`}
                      >
                        {row.isActive ? (
                          <EyeOff className="size-3.5" aria-hidden="true" />
                        ) : (
                          <Power className="size-3.5" aria-hidden="true" />
                        )}
                        {row.isActive ? "Deactivate" : "Activate"}
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
