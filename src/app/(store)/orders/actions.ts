"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getViewer, requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { cancelOwnOrder } from "@/server/modules/orders/customer-orders";
import { field, type FormState } from "@/lib/form-state";

export async function cancelOrderAction(_: FormState, formData: FormData): Promise<FormState> {
  const orderNumber = field(formData, "orderNumber");
  if (!(await getViewer())) redirect(`/login?next=/orders/${encodeURIComponent(orderNumber)}`);
  const viewer = await requirePermission(Permission.CancelOwnOrder);

  const result = await cancelOwnOrder(viewer, orderNumber, field(formData, "seenAt"));
  revalidatePath(`/orders/${orderNumber}`);
  revalidatePath("/orders");
  if (result.ok) redirect(`/orders/${encodeURIComponent(orderNumber)}?cancelled=1`);
  if (result.reason === "not-found") return { error: "We could not find this order." };
  return { error: result.message };
}
