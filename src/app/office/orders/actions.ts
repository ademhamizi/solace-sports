"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/form-state";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { orderStatusCodes } from "@/server/db/schema";
import { changeOrderStatus, refundPayment } from "@/server/modules/orders/mutations";

const orderReference = z.object({
  orderId: z.number().int().min(1).max(2_147_483_647),
  expectedStatus: z.enum(orderStatusCodes),
});
const advanceInput = orderReference.extend({
  status: z.enum(orderStatusCodes).exclude(["CANCELLED"]),
});

function refreshOrders(orderId: number) {
  revalidatePath("/office/orders");
  revalidatePath(`/office/orders/${orderId}`);
}

export async function advanceOrderAction(input: z.input<typeof advanceInput>): Promise<FormState> {
  const viewer = await requirePermission(Permission.UpdateOrderStatus);
  const parsed = advanceInput.safeParse(input);
  if (!parsed.success) return { error: "Invalid order status change." };

  const result = await changeOrderStatus(viewer, parsed.data);
  if (result.notice) refreshOrders(parsed.data.orderId);
  return result;
}

export async function cancelOrderAction(
  input: z.input<typeof orderReference>,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const viewer = await requirePermission(Permission.CancelAnyOrder);
  const parsed = orderReference.safeParse(input);
  if (!parsed.success) return { error: "Invalid order cancellation." };

  const reason = formData.get("reason");
  const result = await changeOrderStatus(viewer, {
    ...parsed.data,
    status: "CANCELLED",
    reason: typeof reason === "string" ? reason : "",
  });
  if (result.notice) refreshOrders(parsed.data.orderId);
  return result;
}

export async function refundPaymentAction(reference: { orderId: number; paymentId: number }): Promise<FormState> {
  const viewer = await requirePermission(Permission.UpdateOrderStatus);
  const result = await refundPayment(viewer, reference);
  if (result.notice) revalidatePath(`/office/orders/${reference.orderId}`);
  return result;
}
