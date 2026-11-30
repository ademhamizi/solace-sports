import { BadgeCheck, KeyRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { formatDate, formatDay, greeting } from "@/lib/dates";
import { accessSummary } from "@/server/auth/access";
import { can, requireStaff } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { listOpenAlerts } from "@/server/modules/inventory/open-alerts";
import { countStockShortages } from "@/server/modules/inventory/queries";
import { countWorkQueueOrders } from "@/server/modules/orders/queries";
import { LowStockAlerts } from "./low-stock-alerts";

export const metadata: Metadata = { title: "Back office" };

export default async function OfficeHome() {
  const viewer = await requireStaff();
  const [access, orders, inventory, alerts] = await Promise.all([
    accessSummary(viewer.accountId, viewer.roleCode),
    can(viewer, Permission.ViewOrders) ? countWorkQueueOrders() : null,
    can(viewer, Permission.ViewStock) ? countStockShortages() : null,
    viewer.roleCode === "MANAGER" ? listOpenAlerts() : null,
  ]);
  const grants = access.filter((line) => line.grantedBy);

  return (
    <div className="max-w-4xl space-y-10">
      <header className="animate-rise">
        <p className="eyebrow text-mute">{formatDay(new Date())}</p>
        <h1 className="display mt-3 text-5xl sm:text-6xl">
          {greeting()},
          <br />
          {viewer.fullName.split(" ")[0]}.
        </h1>
      </header>

      {(orders || inventory) && (
        <div className="grid gap-6 md:grid-cols-5">
          {orders && (
            <section aria-labelledby="order-stats-title" className="space-y-3 md:col-span-3">
              <h2 id="order-stats-title" className="text-lg font-bold">
                Orders
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Statistic href="/office/orders?status=PENDING" label="Pending" value={orders.pending} />
                <Statistic href="/office/orders?status=PROCESSING" label="Processing" value={orders.processing} />
                <Statistic href="/office/orders?status=SHIPPED" label="Shipped" value={orders.shipped} />
              </div>
            </section>
          )}
          {inventory && (
            <section aria-labelledby="inventory-stats-title" className="space-y-3 md:col-span-2">
              <h2 id="inventory-stats-title" className="text-lg font-bold">
                Inventory
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <Statistic href="/office/stock?status=low" label="Low stock" value={inventory.low} />
                <Statistic href="/office/stock?status=out" label="Out of stock" value={inventory.out} />
              </div>
            </section>
          )}
        </div>
      )}

      {alerts && <LowStockAlerts alerts={alerts} />}

      <section aria-labelledby="access-title" className="rounded-3xl border border-line bg-chalk">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-6 py-5">
          <div>
            <h2 id="access-title" className="text-lg font-bold">
              Your access
            </h2>
            <p className="text-sm text-mute">
              What your {viewer.roleCode.toLowerCase()} role allows
              {grants.length > 0 &&
                `, plus ${grants.length} permission${grants.length > 1 ? "s" : ""} granted by a manager`}
              .
            </p>
          </div>
          <span className="eyebrow rounded-full bg-ink px-3 py-1.5 text-lime">{access.length} permissions</span>
        </div>

        <ul className="divide-y divide-line">
          {access.map((line) => (
            <li key={line.code} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-6 py-3.5">
              {line.grantedBy ? (
                <KeyRound className="size-4 text-ink" aria-hidden="true" />
              ) : (
                <BadgeCheck className="size-4 text-fog" aria-hidden="true" />
              )}
              <span className="flex-1 text-sm">{line.description}</span>
              {line.grantedBy ? (
                <span className="rounded-full bg-lime px-2.5 py-1 text-xs font-medium text-ink">
                  Granted by {line.grantedBy} · {formatDate(line.grantedAt!)}
                </span>
              ) : (
                <span className="font-mono text-[0.7rem] text-fog">{line.code}</span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Statistic({ href, label, value }: { href: string; label: string; value: number }) {
  return (
    <Link href={href} className="rounded-2xl border border-line bg-chalk p-4 transition hover:border-ink">
      <span className="block text-sm font-semibold">{label}</span>
      <span className="mt-3 block text-3xl font-extrabold tabular-nums">{value}</span>
    </Link>
  );
}
