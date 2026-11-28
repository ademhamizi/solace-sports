import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { formatDate } from "@/lib/dates";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { getStaffOrderDetails } from "@/server/modules/orders/queries";

export const metadata: Metadata = { title: "Order details" };

export default async function OrderDetailsPage({ params }: PageProps<"/office/orders/[orderId]">) {
  await requirePermission(Permission.ViewOrders);

  const { orderId } = await params;
  const id = Number(orderId);
  if (!/^[1-9][0-9]*$/.test(orderId) || id > 2_147_483_647) notFound();

  const order = await getStaffOrderDetails(id);
  if (!order) notFound();

  return (
    <div className="max-w-6xl space-y-8">
      <header className="space-y-4">
        <ButtonLink href="/office/orders" variant="outline">
          Back to orders
        </ButtonLink>
        <h1 className="display text-5xl sm:text-6xl">Order {order.orderNumber}</h1>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-4 rounded-3xl border border-line bg-chalk p-5">
          <h2 className="text-lg font-bold">Order information</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
            <dt className="text-mute">Customer</dt>
            <dd>{order.customerName}</dd>
            <dt className="text-mute">Date</dt>
            <dd>{formatDate(order.orderDate)}</dd>
            <dt className="text-mute">Status</dt>
            <dd>{order.status}</dd>
            <dt className="text-mute">Total</dt>
            <dd className="tabular-nums">{order.total}</dd>
          </dl>
        </section>

        <section className="space-y-4 rounded-3xl border border-line bg-chalk p-5">
          <h2 className="text-lg font-bold">Delivery details</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
            <dt className="text-mute">Street</dt>
            <dd>{order.deliveryStreet}</dd>
            <dt className="text-mute">City</dt>
            <dd>{order.deliveryCity}</dd>
            <dt className="text-mute">Phone</dt>
            <dd>{order.deliveryPhone}</dd>
            {order.deliveryNotes && (
              <>
                <dt className="text-mute">Notes</dt>
                <dd className="whitespace-pre-wrap">{order.deliveryNotes}</dd>
              </>
            )}
          </dl>
        </section>
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-bold">Ordered items</h2>
        {order.items.length === 0 ? (
          <p className="rounded-3xl border border-dashed border-line p-5 text-sm">This order has no items.</p>
        ) : (
          <div className="overflow-x-auto rounded-3xl border border-line bg-chalk">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-mute">
                <tr>
                  <th scope="col" className="px-5 py-3">
                    Item
                  </th>
                  <th scope="col" className="px-5 py-3 text-right">
                    Quantity
                  </th>
                  <th scope="col" className="px-5 py-3 text-right">
                    Unit price
                  </th>
                  <th scope="col" className="px-5 py-3 text-right">
                    Current stock
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {order.items.map((item) => (
                  <tr key={item.variantId}>
                    <th scope="row" className="px-5 py-4">
                      {item.name}
                      <span className="block font-normal text-mute">
                        {item.sku} · {item.size} · {item.color}
                      </span>
                    </th>
                    <td className="px-5 py-4 text-right tabular-nums">{item.quantity}</td>
                    <td className="px-5 py-4 text-right tabular-nums">{item.unitPrice}</td>
                    <td className="px-5 py-4 text-right tabular-nums">{item.stockQuantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
