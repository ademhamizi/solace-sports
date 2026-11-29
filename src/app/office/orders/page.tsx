import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { Button, ButtonLink } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { orderStatusCodes } from "@/server/db/schema";
import { listStaffOrders } from "@/server/modules/orders/queries";
import { filterControlClass, filterFieldClass } from "../filter-styles";

export const metadata: Metadata = { title: "Orders" };

const day = z.iso.date().optional().catch(undefined);
const filtersSchema = z.object({
  status: z.enum(orderStatusCodes).optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
  from: day,
  to: day,
  page: z.coerce.number().int().safe().min(1).optional().catch(undefined),
});

function pageHref(filters: z.infer<typeof filtersSchema>, page: number) {
  const params = new URLSearchParams({ page: String(page) });
  for (const key of ["status", "q", "from", "to"] as const) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  return `/office/orders?${params}`;
}

export default async function OrdersPage({ searchParams }: PageProps<"/office/orders">) {
  await requirePermission(Permission.ViewOrders);

  const filters = filtersSchema.parse(await searchParams);
  const { rows, page, pages } = await listStaffOrders(filters);

  return (
    <div className="max-w-6xl space-y-8">
      <h1 className="display text-5xl sm:text-6xl">Orders</h1>

      <form
        className="grid items-end gap-3 rounded-2xl border border-line bg-chalk p-3 sm:grid-cols-2 xl:grid-cols-5"
        role="search"
      >
        <label className={filterFieldClass}>
          <span>Search</span>
          <input
            name="q"
            defaultValue={filters.q}
            maxLength={100}
            placeholder="Order # or customer"
            className={filterControlClass}
          />
        </label>
        <label className={filterFieldClass}>
          <span>Status</span>
          <select name="status" defaultValue={filters.status ?? ""} className={filterControlClass}>
            <option value="">All statuses</option>
            {orderStatusCodes.map((status) => (
              <option key={status} value={status}>
                {status[0] + status.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        <label className={filterFieldClass}>
          <span>From</span>
          <input type="date" name="from" defaultValue={filters.from} className={filterControlClass} />
        </label>
        <label className={filterFieldClass}>
          <span>To</span>
          <input type="date" name="to" defaultValue={filters.to} className={filterControlClass} />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="ink">
            Apply
          </Button>
          {(filters.status || filters.q || filters.from || filters.to) && (
            <ButtonLink href="/office/orders" variant="ghost">
              Clear
            </ButtonLink>
          )}
        </div>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line px-6 py-16 text-center">
          No orders match these filters.
        </p>
      ) : (
        <div className="min-w-0 overflow-x-auto rounded-3xl border border-line bg-chalk">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-mute">
              <tr>
                <th scope="col" className="px-5 py-3">
                  Order number
                </th>
                <th scope="col" className="px-5 py-3">
                  Customer
                </th>
                <th scope="col" className="px-5 py-3">
                  Date
                </th>
                <th scope="col" className="px-5 py-3">
                  Status
                </th>
                <th scope="col" className="px-5 py-3 text-right">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((order) => (
                <tr key={order.orderId}>
                  <th scope="row" className="px-5 py-4">
                    <Link href={`/office/orders/${order.orderId}`} className="underline underline-offset-4">
                      {order.orderNumber}
                    </Link>
                  </th>
                  <td className="px-5 py-4">{order.customerName}</td>
                  <td className="whitespace-nowrap px-5 py-4">{formatDate(order.orderDate)}</td>
                  <td className="px-5 py-4">{order.status}</td>
                  <td className="px-5 py-4 text-right tabular-nums">{order.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <nav aria-label="Order pages" className="grid grid-cols-3 items-center text-sm">
          {page > 1 && (
            <ButtonLink href={pageHref(filters, page - 1)} variant="ghost" className="justify-self-start">
              Previous
            </ButtonLink>
          )}
          <span className="col-start-2 text-center text-mute">
            Page {page} of {pages}
          </span>
          {page < pages && (
            <ButtonLink href={pageHref(filters, page + 1)} variant="ghost" className="col-start-3 justify-self-end">
              Next
            </ButtonLink>
          )}
        </nav>
      )}
    </div>
  );
}
