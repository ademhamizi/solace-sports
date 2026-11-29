import { ChevronLeft, CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { cx } from "@/lib/cx";
import { formatPrice } from "@/lib/money";
import { storeInfo, telHref } from "@/lib/store-info";
import { can, getViewer, requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { getOwnOrder, type OwnOrder } from "@/server/modules/orders/customer-orders";
import { CancelOrder } from "./cancel-order";
import { StatusBadge } from "../status-badge";

export const metadata: Metadata = { title: "Your order" };

const paymentLabel = { PENDING: "To pay", PAID: "Paid", DECLINED: "Declined", FAILED: "Failed", REFUNDED: "Refunded" };

const paidWith = (p: OwnOrder["payment"]) =>
  p?.method === "ONLINE_SIM"
    ? `Card ending in ${p.cardLast4}`
    : p?.method === "WHISH_SIM"
      ? `Whish, number ending in ${p.cardLast4}`
      : "Cash on delivery";

const when = (date: Date) =>
  date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Beirut" });

/**
 * An order's details (FR-CUS-30, FR-CUS-32, FR-CUS-33, FR-CUS-50 to FR-CUS-55).
 * Customers only ever see their own orders (FR-CUS-34).
 */
export default async function OrderPage({ params, searchParams }: PageProps<"/orders/[orderNumber]">) {
  const { orderNumber } = await params;
  if (!(await getViewer())) redirect(`/login?next=/orders/${encodeURIComponent(orderNumber)}`);
  const viewer = await requirePermission(Permission.PlaceOrders);

  const [order, { placed, cancelled }] = await Promise.all([getOwnOrder(viewer.accountId, orderNumber), searchParams]);
  if (!order) notFound();

  const pending = order.statusCode === "PENDING";

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <Link href="/orders" className="inline-flex items-center gap-1 text-sm font-medium text-mute hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden="true" /> My orders
      </Link>

      {placed && (
        <div className="rounded-3xl bg-ink p-6 text-chalk sm:p-8">
          <CircleCheck className="size-10 text-lime" aria-hidden="true" />
          <h1 className="display mt-4 text-4xl sm:text-5xl">Thank you for your order</h1>
          <p className="mt-3 text-chalk/75">
            Your order number is <strong className="font-mono text-lime">{order.orderNumber}</strong>. Keep it in case
            you need to contact us.
          </p>
        </div>
      )}
      {cancelled && order.statusCode === "CANCELLED" && (
        <Notice tone="success">
          Order {order.orderNumber} is cancelled
          {order.payment?.status === "REFUNDED" ? " and your payment has been refunded" : ""}.
        </Notice>
      )}

      <section className="space-y-6 rounded-3xl border border-line bg-chalk p-5 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow text-mute">Order</p>
            {placed ? (
              <p className="mt-1 font-mono text-xl">{order.orderNumber}</p>
            ) : (
              <h1 className="mt-1 font-mono text-2xl">{order.orderNumber}</h1>
            )}
            <p className="mt-1 text-sm text-mute">Placed {when(order.orderDate)}</p>
          </div>
          <StatusBadge status={order.statusCode} />
        </div>

        {order.cancelReason && (
          <p className="rounded-xl bg-paper px-4 py-3 text-sm">
            <span className="font-semibold">Reason for cancelling:</span> {order.cancelReason}
          </p>
        )}

        <ul className="divide-y divide-line border-y border-line">
          {order.items.map((item) => (
            <li key={`${item.productId}-${item.size}-${item.color}`} className="flex items-center gap-4 py-3">
              <Link href={`/shop/${item.productId}`} className="size-14 shrink-0 overflow-hidden rounded-lg bg-ink">
                {item.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.imageUrl} alt="" className="size-full object-cover" />
                )}
              </Link>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">{item.name}</p>
                <p className="text-mute">
                  {item.size} · {item.color} · {item.quantity} × {formatPrice(item.unitPrice)}
                </p>
              </div>
              <p className="font-mono text-sm tabular-nums">
                {formatPrice((Number(item.unitPrice) * item.quantity).toFixed(2))}
              </p>
            </li>
          ))}
        </ul>

        <dl className="grid gap-6 text-sm sm:grid-cols-3">
          <div>
            <dt className="eyebrow text-mute">Deliver to</dt>
            <dd className="mt-2 leading-relaxed">
              {order.deliveryStreet}
              <br />
              {order.deliveryCity}
              <br />
              {order.deliveryPhone}
              {order.deliveryNotes && <span className="block text-mute">“{order.deliveryNotes}”</span>}
            </dd>
          </div>
          <div>
            <dt className="eyebrow text-mute">Payment</dt>
            <dd className="mt-2">
              {paidWith(order.payment)}
              {order.payment && <span className="block text-mute">{paymentLabel[order.payment.status]}</span>}
            </dd>
          </div>
          <div>
            <dt className="eyebrow text-mute">Total</dt>
            <dd className="mt-2 font-mono text-lg tabular-nums">{formatPrice(order.totalAmount)}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="history-title" className="rounded-3xl border border-line bg-chalk p-5 sm:p-8">
        <h2 id="history-title" className="font-semibold">
          Order history
        </h2>
        <ol className="mt-4 space-y-4">
          {order.history.map((step, i) => (
            <li key={i} className="flex gap-3">
              <span
                className={cx(
                  "mt-1.5 size-2.5 shrink-0 rounded-full",
                  i === order.history.length - 1 ? "bg-lime ring-4 ring-lime/30" : "bg-fog",
                )}
                aria-hidden="true"
              />
              <div className="text-sm">
                <p className="font-semibold">{step.status}</p>
                <p className="text-mute">
                  <time dateTime={step.changedAt.toISOString()}>{when(step.changedAt)}</time>
                  {step.note && ` · ${step.note}`}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {pending && can(viewer, Permission.CancelOwnOrder) ? (
        <section className="space-y-3">
          <p className="text-sm text-mute">Changed your mind? You can cancel while the order is Pending.</p>
          <CancelOrder
            orderNumber={order.orderNumber}
            seenAt={order.updatedAt.toISOString()}
            refund={order.payment?.status === "PAID"}
          />
        </section>
      ) : (
        // FR-CUS-54: Processing, Shipped and Delivered orders send the customer to the store.
        order.statusCode !== "CANCELLED" && (
          <p className="text-sm text-mute">
            This order is {order.statusCode === "DELIVERED" ? "already delivered" : "already being prepared"}, so it can
            no longer be cancelled online. Please contact the store: call us on{" "}
            <a href={telHref(storeInfo.phone)} className="font-semibold text-ink underline">
              {storeInfo.phone}
            </a>{" "}
            or see{" "}
            <Link href="/contact" className="font-semibold text-ink underline">
              all contact details
            </Link>
            .
          </p>
        )
      )}

      <ButtonLink href="/shop" variant="ink">
        Continue shopping
      </ButtonLink>
    </div>
  );
}
