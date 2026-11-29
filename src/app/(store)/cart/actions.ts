"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getViewer, requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { addToCart, removeFromCart, setCartQuantity } from "@/server/modules/cart/cart";
import { placeOrder } from "@/server/modules/checkout/place-order";
import { field, type FormState } from "@/lib/form-state";

const whole = (value: string) => (/^\d+$/.test(value) ? Number(value) : NaN);

/** FR-CUS-23: a guest is sent to sign in, then straight back to the page they were on. */
async function shopper(back: string) {
  if (!(await getViewer())) redirect(`/login?next=${encodeURIComponent(back)}`);
  return requirePermission(Permission.PlaceOrders);
}

export async function addToCartAction(_: FormState, formData: FormData): Promise<FormState> {
  const productId = whole(field(formData, "productId"));
  const viewer = await shopper(`/shop/${productId}`);

  const variantId = whole(field(formData, "variantId"));
  if (!variantId) return { error: "Choose a size and colour first." };

  const result = await addToCart(viewer.accountId, variantId, whole(field(formData, "quantity")));
  if (!result.ok) return { error: result.error };

  revalidatePath("/", "layout");
  return { notice: "Added to your cart.", done: true };
}

/** Quantity and remove buttons on the cart page; problems come back in the address bar. */
export async function updateCartAction(formData: FormData) {
  const viewer = await shopper("/cart");
  const variantId = whole(field(formData, "variantId"));
  const intent = field(formData, "intent");

  const quantity =
    intent === "remove"
      ? 0
      : intent === "increase"
        ? whole(field(formData, "quantity")) + 1
        : intent === "decrease"
          ? whole(field(formData, "quantity")) - 1
          : whole(field(formData, "quantity"));

  const result =
    quantity === 0
      ? await removeFromCart(viewer.accountId, variantId)
      : await setCartQuantity(viewer.accountId, variantId, quantity);

  revalidatePath("/", "layout");
  if (!result.ok) redirect(`/cart?error=${encodeURIComponent(result.error)}`);
}

export async function checkoutAction(_: FormState, formData: FormData): Promise<FormState> {
  const viewer = await shopper("/checkout");

  const choice = field(formData, "addressId");
  const delivery = {
    street: field(formData, "street"),
    city: field(formData, "city"),
    phone: field(formData, "phone"),
    notes: field(formData, "notes"),
  };
  const picked = field(formData, "method");
  const method = picked === "ONLINE_SIM" || picked === "WHISH_SIM" ? picked : "COD";

  const result = await placeOrder(viewer, {
    addressId: choice && choice !== "new" ? whole(choice) : null,
    delivery,
    saveAddress: field(formData, "saveAddress") === "on",
    method,
    card:
      method === "ONLINE_SIM"
        ? {
            name: field(formData, "cardName"),
            number: field(formData, "cardNumber"),
            expiry: field(formData, "cardExpiry"),
            cvc: field(formData, "cardCvc"),
          }
        : undefined,
    whish:
      method === "WHISH_SIM" ? { phone: field(formData, "whishPhone"), code: field(formData, "whishCode") } : undefined,
  });

  // Card numbers and Whish codes are never sent back to the browser.
  const values = {
    ...delivery,
    addressId: choice,
    method,
    cardName: field(formData, "cardName"),
    whishPhone: field(formData, "whishPhone"),
  };
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors, values };

  revalidatePath("/", "layout");
  redirect(`/orders/${result.orderNumber}?placed=1`);
}
