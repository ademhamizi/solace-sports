"use server";

import { revalidatePath } from "next/cache";
import { field, type FormState } from "@/lib/form-state";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { adjustStock, sendLowStockAlert } from "@/server/modules/inventory/mutations";

export async function adjustStockAction(
  reference: { variantId: number; expectedStock: number },
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const viewer = await requirePermission(Permission.AdjustStock);
  const type = field(formData, "type");

  const quantity = field(formData, "quantity").trim();
  const result = await adjustStock(viewer, reference, type, /^[0-9]+$/.test(quantity) ? Number(quantity) : NaN);
  if (result.notice) revalidatePath("/office/stock");
  return result;
}

export async function sendLowStockAlertAction(variantId: number): Promise<FormState> {
  const viewer = await requirePermission(Permission.ViewStock);
  if (viewer.roleCode !== "EMPLOYEE") return { error: "Only employees can send low-stock alerts." };

  const result = await sendLowStockAlert(viewer, variantId);
  if (result.notice) revalidatePath("/office/stock");
  return result;
}
