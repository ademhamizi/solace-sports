import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer, requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { getCart } from "@/server/modules/cart/cart";
import { savedAddresses } from "@/server/modules/checkout/place-order";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "Checkout" };

/** Checkout (FR-CUS-24 to FR-CUS-30). */
export default async function CheckoutPage() {
  if (!(await getViewer())) redirect("/login?next=/checkout");
  const viewer = await requirePermission(Permission.PlaceOrders);
  const [cart, addresses] = await Promise.all([getCart(viewer.accountId), savedAddresses(viewer.accountId)]);

  // FR-CUS-24: no checkout with an empty cart, or with items that can no longer be bought.
  if (!cart.ready) redirect("/cart");

  return (
    <div className="space-y-8">
      <header>
        <p className="eyebrow text-mute">Checkout</p>
        <h1 className="display mt-3 text-5xl">Delivery &amp; payment</h1>
      </header>
      <CheckoutForm
        items={cart.items.map((item) => ({
          variantId: item.variantId,
          name: item.name,
          size: item.size,
          color: item.color,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
          imageUrl: item.imageUrl,
        }))}
        total={cart.total}
        addresses={addresses.map((a) => ({
          addressId: a.addressId,
          street: a.street,
          city: a.city,
          phone: a.phone,
          notes: a.notes,
        }))}
      />
    </div>
  );
}
