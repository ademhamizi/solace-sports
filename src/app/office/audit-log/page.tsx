import { ChevronLeft, ChevronRight, Lock, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { z } from "zod";
import { ButtonLink } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { cx } from "@/lib/cx";
import { dayKey, relativeDay } from "@/lib/dates";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import type { AuditKind } from "@/server/modules/audit/events";
import { type AuditRow, countByKind, searchAuditLog } from "@/server/modules/audit/search";
import { AuditEntry, kindStyle } from "./entry";

export const metadata: Metadata = { title: "Audit log" };

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .catch(undefined);
const filtersSchema = z.object({
  kind: z.enum(["access", "alert", "permission", "change"]).optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
  from: day,
  to: day,
  page: z.coerce.number().int().min(1).optional().catch(undefined),
});

const kinds: { kind: AuditKind; label: string; hint: string }[] = [
  { kind: "access", label: "Access", hint: "Sign-ins, sign-outs, resets" },
  { kind: "alert", label: "Alerts", hint: "Failures, lockouts, refusals" },
  { kind: "permission", label: "Permissions", hint: "Grants and staff status" },
  { kind: "change", label: "Changes", hint: "Prices, stock, orders" },
];

type Filters = z.infer<typeof filtersSchema>;

function hrefWith(filters: Filters, changes: Partial<Filters>) {
  const merged = { ...filters, page: undefined, ...changes };
  const params = new URLSearchParams(
    Object.entries(merged).flatMap(([key, value]) => (value ? [[key, String(value)]] : [])),
  );
  const query = params.toString();
  return query ? `/office/audit-log?${query}` : "/office/audit-log";
}

function groupByDay(rows: AuditRow[]) {
  const groups = new Map<string, AuditRow[]>();
  for (const row of rows) {
    const key = dayKey(row.at);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()];
}

export default async function AuditLogPage({ searchParams }: PageProps<"/office/audit-log">) {
  await requirePermission(Permission.ViewAuditLog);

  const filters = filtersSchema.parse(await searchParams);
  const query = { kind: filters.kind, search: filters.q, from: filters.from, to: filters.to, page: filters.page };
  const [result, totals] = await Promise.all([searchAuditLog(query), countByKind(query)]);
  const everything = Object.values(totals).reduce((a, b) => a + b, 0);
  const filtered = Boolean(filters.q || filters.from || filters.to);

  return (
    <div className="max-w-6xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 animate-rise">
        <div>
          <p className="eyebrow text-mute">Security</p>
          <h1 className="display mt-3 text-5xl sm:text-6xl">Audit log</h1>
          <p className="mt-3 max-w-xl text-mute">
            Every sign-in, refusal and permission grant, and every staff change to a price, stock level or order status.
          </p>
        </div>
        <p className="flex items-center gap-2 rounded-full border border-line bg-chalk px-3.5 py-2 text-xs font-medium">
          <Lock className="size-3.5" aria-hidden="true" /> Append-only. Entries cannot be edited or deleted.
        </p>
      </header>

      <nav aria-label="Filter by kind" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile
          href={hrefWith(filters, { kind: undefined })}
          active={!filters.kind}
          label="Everything"
          hint={filtered ? "Matching your filters" : "All recorded events"}
          value={everything}
        />
        {kinds.map(({ kind, label, hint }) => (
          <Tile
            key={kind}
            href={hrefWith(filters, { kind })}
            active={filters.kind === kind}
            label={label}
            hint={hint}
            value={totals[kind]}
            dot={kindStyle[kind]}
          />
        ))}
      </nav>

      <form
        className="grid gap-3 rounded-2xl border border-line bg-chalk p-3 sm:grid-cols-[minmax(0,1fr)_10rem_10rem_auto]"
        role="search"
      >
        {filters.kind && <input type="hidden" name="kind" value={filters.kind} />}
        <label className="relative">
          <span className="sr-only">Search</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-fog"
            aria-hidden="true"
          />
          <input
            name="q"
            defaultValue={filters.q}
            placeholder="Name, email, product, order or IP"
            className={cx(inputClass, "pl-11")}
          />
        </label>
        <label>
          <span className="sr-only">From</span>
          <input type="date" name="from" defaultValue={filters.from} className={inputClass} aria-label="From date" />
        </label>
        <label>
          <span className="sr-only">To</span>
          <input type="date" name="to" defaultValue={filters.to} className={inputClass} aria-label="To date" />
        </label>
        <div className="flex gap-2">
          <button className="h-12 flex-1 rounded-xl bg-ink px-5 text-sm font-semibold text-chalk hover:bg-ink-3">
            Apply
          </button>
          {(filtered || filters.kind) && (
            <Link
              href="/office/audit-log"
              className="grid h-12 place-items-center rounded-xl px-4 text-sm font-medium text-mute hover:bg-paper hover:text-ink"
            >
              Clear
            </Link>
          )}
        </div>
      </form>

      {result.rows.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line px-6 py-16 text-center">
          <p className="font-semibold">Nothing matches these filters.</p>
          <ButtonLink href="/office/audit-log" variant="outline" className="mt-5 h-10">
            Show everything
          </ButtonLink>
        </div>
      ) : (
        <div className="rounded-3xl border border-line bg-chalk px-4 sm:px-6">
          {groupByDay(result.rows).map((rows) => (
            <section key={dayKey(rows[0].at)} aria-label={relativeDay(rows[0].at)}>
              <h2 className="sticky top-0 z-10 -mx-4 border-b border-line bg-chalk/95 px-4 py-3 text-sm font-bold backdrop-blur sm:-mx-6 sm:px-6">
                {relativeDay(rows[0].at)}
                <span className="ml-2 font-mono text-xs font-normal text-fog">{rows.length}</span>
              </h2>
              <ol className="divide-y divide-line/70">
                {rows.map((row) => (
                  <AuditEntry key={row.id} row={row} />
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}

      {result.pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-between text-sm">
          <PageLink href={hrefWith(filters, { page: result.page - 1 })} disabled={result.page <= 1}>
            <ChevronLeft className="size-4" aria-hidden="true" /> Newer
          </PageLink>
          <span className="font-mono text-xs text-mute">
            Page {result.page} of {result.pages} · {result.total} entries
          </span>
          <PageLink href={hrefWith(filters, { page: result.page + 1 })} disabled={result.page >= result.pages}>
            Older <ChevronRight className="size-4" aria-hidden="true" />
          </PageLink>
        </nav>
      )}
    </div>
  );
}

function Tile({
  href,
  active,
  label,
  hint,
  value,
  dot,
}: {
  href: string;
  active: boolean;
  label: string;
  hint: string;
  value: number;
  dot?: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cx(
        "group rounded-2xl border p-4 transition",
        active ? "border-ink bg-ink text-chalk" : "border-line bg-chalk hover:border-ink",
      )}
    >
      <span className="flex items-center gap-2 text-sm font-semibold">
        {dot && <span className={cx("size-2 rounded-full", dot)} aria-hidden="true" />}
        {label}
      </span>
      <span
        className={cx("mt-3 block text-3xl font-extrabold tabular-nums [font-stretch:125%]", active && "text-lime")}
      >
        {value}
      </span>
      <span className={cx("mt-1 block text-xs", active ? "text-fog" : "text-mute")}>{hint}</span>
    </Link>
  );
}

function PageLink({ href, disabled, children }: { href: string; disabled: boolean; children: ReactNode }) {
  if (disabled) return <span className="flex items-center gap-1 text-fog">{children}</span>;
  return (
    <Link href={href} className="flex items-center gap-1 rounded-full px-3 py-2 font-medium hover:bg-chalk">
      {children}
    </Link>
  );
}
