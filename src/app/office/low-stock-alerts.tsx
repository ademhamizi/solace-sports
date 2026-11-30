import { BellRing, CheckCheck } from "lucide-react";
import Link from "next/link";
import { formatDate, formatTime } from "@/lib/dates";
import { listOpenAlerts } from "@/server/modules/inventory/open-alerts";

/**
 * The manager dashboard's list of open low-stock alerts (FR-MGR-26): product, size,
 * colour, current quantity, date and the employee who sent it. "Restock" opens that size
 * on the product page; saving a new quantity there closes the alert.
 */
export async function LowStockAlerts() {
  const alerts = await listOpenAlerts();

  return (
    <section aria-labelledby="alerts-title" className="rounded-3xl border border-line bg-chalk">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-6 py-5">
        <div>
          <h2 id="alerts-title" className="flex items-center gap-2 text-lg font-bold">
            <BellRing className="size-4" aria-hidden="true" /> Low-stock alerts
          </h2>
          <p className="text-sm text-mute">
            Sent by employees. An alert closes when you update the stock of that size.
          </p>
        </div>
        <span className="eyebrow rounded-full bg-ink px-3 py-1.5 text-lime">{alerts.length} open</span>
      </div>

      {alerts.length === 0 ? (
        <p className="flex items-center gap-2 px-6 py-5 text-sm text-mute" role="status">
          <CheckCheck className="size-4" aria-hidden="true" /> No open alerts. Nothing needs restocking.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {alerts.map((alert) => (
            <li key={alert.alertId} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-6 py-3.5 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{alert.productName}</span>
                <span className="block text-mute">
                  Size {alert.size}, {alert.color} · <span className="font-mono text-xs">{alert.sku}</span>
                </span>
              </span>
              <span className="text-right">
                <span className="block font-mono font-semibold">{alert.quantity} left</span>
                <span className="block text-xs text-mute">threshold {alert.lowStockThreshold}</span>
              </span>
              <span className="w-44 text-right text-xs text-mute">
                {alert.sentBy}
                <br />
                {formatDate(alert.sentAt)}, {formatTime(alert.sentAt).slice(0, 5)}
              </span>
              <Link
                href={`/office/products/${alert.productId}?variant=${alert.variantId}#variant-form`}
                className="rounded-full bg-lime px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-ink hover:text-lime"
              >
                Restock
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
