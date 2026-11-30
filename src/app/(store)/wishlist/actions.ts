"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getViewer, requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { addToWishlist, moveToCart, removeFromWishlist } from "@/server/modules/wishlist/wishlist";
import { field, type FormState } from "@/lib/form-state";

const whole = (value: string) => (/^\d+$/.test(value) ? Number(value) : NaN);

/** FR-CUS-23: a guest is sent to sign in, then straight back to the page they were on. */
async function shopper(back: string) {
  if (!(await getViewer())) redirect(`/login?next=${encodeURIComponent(back)}`);
  return requirePermission(Permission.PlaceOrders);
}

/** The Add to wishlist / Saved button on a product page (FR-CUS-21). */
export async function toggleWishlistAction(_: FormState, formData: FormData): Promise<FormState> {
  const productId = whole(field(formData, "productId"));
  const viewer = await shopper(`/shop/${productId}`);

  const result =
    field(formData, "intent") === "remove"
      ? await removeFromWishlist(viewer.accountId, productId)
      : await addToWishlist(viewer.accountId, productId);
  if (!result.ok) return { error: result.error };

  revalidatePath("/", "layout");
  return { notice: result.message, done: true };
}

/** Remove and Move to cart on the wishlist page; the outcome comes back in the address bar. */
export async function updateWishlistAction(formData: FormData) {
  const viewer = await shopper("/wishlist");
  const productId = whole(field(formData, "productId"));

  const result =
    field(formData, "intent") === "move"
      ? await moveToCart(viewer.accountId, productId, whole(field(formData, "variantId")))
      : await removeFromWishlist(viewer.accountId, productId);

  revalidatePath("/", "layout");
  const outcome = result.ok
    ? `notice=${encodeURIComponent(result.message)}`
    : `error=${encodeURIComponent(result.error)}`;
  redirect(`/wishlist?${outcome}`);
}
