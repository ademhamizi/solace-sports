import type { OrderStatusCode } from "@/server/db/schema";

const nextStatuses = {
  PENDING: "PROCESSING",
  PROCESSING: "SHIPPED",
  SHIPPED: "DELIVERED",
  DELIVERED: null,
  CANCELLED: null,
} as const satisfies Record<OrderStatusCode, OrderStatusCode | null>;

export function nextOrderStatus(current: OrderStatusCode) {
  return nextStatuses[current];
}

export function canCancelOrder(current: OrderStatusCode) {
  return nextOrderStatus(current) !== null;
}
