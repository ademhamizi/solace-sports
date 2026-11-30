"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getViewer, requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import {
  addKitToCart,
  addToKit,
  createKit,
  deleteKit,
  type KitResult,
  removeFromKit,
  renameKit,
} from "@/server/modules/kits/kits";
import { field } from "@/lib/form-state";

const whole = (value: string) => (/^\d+$/.test(value) ? Number(value) : NaN);

/** FR-CUS-23: kits are for signed-in customers; a guest is sent to sign in first. */
async function shopper(back: string) {
  if (!(await getViewer())) redirect(`/login?next=${encodeURIComponent(back)}`);
  return requirePermission(Permission.PlaceOrders);
}

/** Back to the kit page with the outcome, keeping the product search the customer had open. */
function backToKit(kitId: number, formData: FormData, result: KitResult): never {
  const params = new URLSearchParams();
  for (const key of ["q", "sport"]) {
    const value = field(formData, key);
    if (value) params.set(key, value);
  }
  params.set(result.ok ? "notice" : "error", result.ok ? result.message : result.error);
  redirect(`/kits/${kitId}?${params}`);
}

export async function createKitAction(formData: FormData) {
  const viewer = await shopper("/kits");
  const result = await createKit(viewer.accountId, field(formData, "name") || undefined);
  if (!result.ok) redirect(`/kits?error=${encodeURIComponent(result.error)}`);
  redirect(`/kits/${result.kitId}`);
}

/** Every button on the kit page: rename, add, remove, add to cart, delete. */
export async function updateKitAction(formData: FormData) {
  const kitId = whole(field(formData, "kitId"));
  const viewer = await shopper(Number.isInteger(kitId) ? `/kits/${kitId}` : "/kits");
  const variantId = whole(field(formData, "variantId"));

  switch (field(formData, "intent")) {
    case "rename":
      return backToKit(kitId, formData, await renameKit(viewer.accountId, kitId, field(formData, "name")));
    case "add":
      return backToKit(kitId, formData, await addToKit(viewer.accountId, kitId, variantId));
    case "remove":
      return backToKit(kitId, formData, await removeFromKit(viewer.accountId, kitId, variantId));
    case "cart": {
      const result = await addKitToCart(viewer.accountId, kitId);
      revalidatePath("/", "layout");
      return backToKit(kitId, formData, result);
    }
    case "delete": {
      const result = await deleteKit(viewer.accountId, kitId);
      if (!result.ok) return backToKit(kitId, formData, result);
      redirect(`/kits?notice=${encodeURIComponent(result.message)}`);
    }
    default:
      return backToKit(kitId, formData, { ok: false, error: "Something went wrong. Try again." });
  }
}
