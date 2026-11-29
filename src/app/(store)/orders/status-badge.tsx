import { cx } from "@/lib/cx";
import type { OrderStatusCode } from "@/server/db/schema";

/** The five order statuses as customers see them (FR-CUS-33). */
export const statusLabel: Record<OrderStatusCode, string> = {
  PENDING: "Pending",
  PROCESSING: "Processing",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

const tone: Record<OrderStatusCode, string> = {
  PENDING: "bg-lime text-ink",
  PROCESSING: "bg-ink text-lime",
  SHIPPED: "bg-ink text-chalk",
  DELIVERED: "bg-ok-soft text-ok",
  CANCELLED: "bg-danger-soft text-danger",
};

export function StatusBadge({ status }: { status: OrderStatusCode }) {
  return (
    <span className={cx("rounded-full px-3 py-1.5 text-sm font-semibold whitespace-nowrap", tone[status])}>
      {statusLabel[status]}
    </span>
  );
}
