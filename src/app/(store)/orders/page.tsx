import { ChevronRight, Package } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { formatPrice } from "@/lib/money";
import { getViewer, requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { listOwnOrders } from "@/server/modules/orders/customer-orders";
import { StatusBadge } from "./status-badge";

export const metadata: Metadata = { title: "My orders" };

/** The customer's orders with date, number, total and status (FR-CUS-31, FR-CUS-33, FR-CUS-34). */
export default async function OrdersPage() {
  if (!(await getViewer())) redirect("/login?next=/orders");
  const viewer = await requirePermission(Permission.PlaceOrders);
  const orders = await listOwnOrders(viewer.accountId);

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header>
        <p className="eyebrow text-mute">My account</p>
        <h1 className="display mt-3 text-5xl">My orders</h1>
        <p className="mt-3 text-mute">
          {orders.length} {orders.length === 1 ? "order" : "orders"}
        </p>
      </header>

      {orders.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line px-6 py-16 text-center">
          <Package className="mx-auto size-10 text-fog" aria-hidden="true" />
          <p className="mt-4 text-lg font-semibold" role="status">
            You have no orders yet.
          </p>
          <ButtonLink href="/shop" variant="ink" className="mt-6">
            Go to the shop
          </ButtonLink>
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-chalk">
          {orders.map((order) => (
            <li key={order.orderNumber}>
              <Link
                href={`/orders/${order.orderNumber}`}
                className="flex items-center gap-4 p-4 transition hover:bg-paper sm:p-5"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-mono font-semibold">{order.orderNumber}</p>
                  <p className="text-sm text-mute">
                    {order.orderDate.toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "Asia/Beirut" })} ·{" "}
                    {order.items} {order.items === 1 ? "item" : "items"}
                  </p>
                </div>
                <p className="hidden font-mono tabular-nums sm:block">{formatPrice(order.totalAmount)}</p>
                <StatusBadge status={order.statusCode} />
                <ChevronRight className="size-4 shrink-0 text-fog" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
