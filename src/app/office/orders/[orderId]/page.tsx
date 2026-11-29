import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { formatDate, formatTime } from "@/lib/dates";
import { can, requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { getStaffOrderDetails } from "@/server/modules/orders/queries";
import { canCancelOrder, nextOrderStatus } from "@/server/modules/orders/transitions";
import { advanceOrderAction, cancelOrderAction, refundPaymentAction } from "../actions";
import { RefundPaymentForm } from "./refund-payment-form";
import { AdvanceOrderForm, CancelOrderForm } from "./status-form";

export const metadata: Metadata = { title: "Order details" };

export default async function OrderDetailsPage({ params }: PageProps<"/office/orders/[orderId]">) {
  const viewer = await requirePermission(Permission.ViewOrders);

  const { orderId } = await params;
  const id = Number(orderId);
  if (!/^[1-9][0-9]*$/.test(orderId) || id > 2_147_483_647) notFound();

  const order = await getStaffOrderDetails(id);
  if (!order) notFound();

  const canUpdateOrder = can(viewer, Permission.UpdateOrderStatus);
  const nextStatus = canUpdateOrder ? nextOrderStatus(order.statusCode) : null;
  const canCancel = can(viewer, Permission.CancelAnyOrder) && canCancelOrder(order.statusCode);
  const orderReference = { orderId: id, expectedStatus: order.statusCode };
  const advanceLabels = {
    PROCESSING: "Start processing",
    SHIPPED: "Mark shipped",
    DELIVERED: order.pendingCod ? "Confirm cash collected and mark delivered" : "Mark delivered",
  };

  return (
    <div className="max-w-6xl space-y-8">
      <header className="space-y-4">
        <ButtonLink href="/office/orders" variant="outline">
          Back to orders
        </ButtonLink>
        <h1 className="display text-4xl sm:text-6xl">
          Order{" "}
          <span className="inline-block max-w-full text-3xl [overflow-wrap:anywhere] sm:text-inherit">
            {order.orderNumber}
          </span>
        </h1>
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
                <dt className="text-mute">Delivery notes</dt>
                <dd className="whitespace-pre-wrap">{order.deliveryNotes}</dd>
              </>
            )}
          </dl>
        </section>
      </div>

      <section className="space-y-4 rounded-3xl border border-line bg-chalk p-5">
        <h2 className="text-lg font-bold">Payment information</h2>
        {order.payments.length === 0 ? (
          <p className="text-sm text-mute">No payment recorded.</p>
        ) : (
          <ul className="divide-y divide-line">
            {order.payments.map((payment) => (
              <li key={payment.paymentId} className="py-3 first:pt-0 last:pb-0">
                {order.payments.length > 1 && (
                  <p className="mb-2 text-sm font-semibold">Payment #{payment.paymentId}</p>
                )}
                <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
                  <dt className="text-mute">Method</dt>
                  <dd>{payment.method}</dd>
                  <dt className="text-mute">Status</dt>
                  <dd>{payment.status}</dd>
                </dl>
                {canUpdateOrder && (payment.status === "PAID" || payment.status === "REFUNDED") && (
                  <RefundPaymentForm
                    paymentId={payment.paymentId}
                    refunded={payment.status === "REFUNDED"}
                    action={refundPaymentAction.bind(null, { orderId: id, paymentId: payment.paymentId })}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {(nextStatus || canCancel) && (
        <section className="space-y-4 rounded-3xl border border-line bg-chalk p-5">
          <h2 className="text-lg font-bold">Order actions</h2>
          {nextStatus && (
            <AdvanceOrderForm
              key={order.statusCode}
              action={advanceOrderAction.bind(null, { ...orderReference, status: nextStatus })}
              label={advanceLabels[nextStatus]}
            />
          )}
          {canCancel && <CancelOrderForm action={cancelOrderAction.bind(null, orderReference)} />}
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-bold">Ordered items</h2>
        {order.items.length === 0 ? (
          <p className="rounded-3xl border border-dashed border-line p-5 text-sm">This order has no items.</p>
        ) : (
          <div className="overflow-x-auto rounded-3xl border border-line bg-chalk">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-mute">
                <tr>
                  <th scope="col" className="px-3 py-3 sm:px-5">
                    Item
                  </th>
                  <th scope="col" className="px-3 py-3 sm:px-5 text-right">
                    Quantity
                  </th>
                  <th scope="col" className="px-3 py-3 sm:px-5 text-right">
                    Unit price
                  </th>
                  <th scope="col" className="px-3 py-3 sm:px-5 text-right">
                    Current stock
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {order.items.map((item) => (
                  <tr key={item.variantId}>
                    <th scope="row" className="px-3 py-4 sm:px-5">
                      {item.name}
                      <span className="block font-normal text-mute">
                        {item.sku} · {item.size} · {item.color}
                      </span>
                    </th>
                    <td className="px-3 py-4 sm:px-5 text-right tabular-nums">{item.quantity}</td>
                    <td className="px-3 py-4 sm:px-5 text-right tabular-nums">{item.unitPrice}</td>
                    <td className="px-3 py-4 sm:px-5 text-right tabular-nums">{item.stockQuantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="space-y-4 rounded-3xl border border-line bg-chalk p-5">
        <h2 className="text-lg font-bold">Order history</h2>
        {order.history.length === 0 ? (
          <p className="text-sm text-mute">No status changes recorded.</p>
        ) : (
          <ol className="divide-y divide-line">
            {order.history.map((entry) => (
              <li key={entry.historyId} className="space-y-1 py-3 text-sm first:pt-0 last:pb-0">
                <p className="font-semibold">{entry.status}</p>
                <p className="text-mute">
                  <time dateTime={entry.changedAt.toISOString()}>
                    {formatDate(entry.changedAt)} {formatTime(entry.changedAt)}
                  </time>
                  {entry.actorName && <> · {entry.actorName}</>}
                </p>
                {entry.note && <p className="whitespace-pre-wrap">{entry.note}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
