import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { formatPrice } from "@/lib/money";
import { getViewer, requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { type CartLine, getCart, MAX_PER_ITEM } from "@/server/modules/cart/cart";
import { updateCartAction } from "./actions";

export const metadata: Metadata = { title: "Cart" };

/** The cart (FR-CUS-18 to FR-CUS-20, FR-CUS-23, FR-CUS-24). */
export default async function CartPage({ searchParams }: PageProps<"/cart">) {
  if (!(await getViewer())) redirect("/login?next=/cart");
  const viewer = await requirePermission(Permission.PlaceOrders);
  const [cart, { error }] = await Promise.all([getCart(viewer.accountId), searchParams]);

  return (
    <div className="space-y-8">
      <header>
        <p className="eyebrow text-mute">Your cart</p>
        <h1 className="display mt-3 text-5xl">Cart</h1>
        <p className="mt-3 text-mute">
          {cart.count} {cart.count === 1 ? "item" : "items"}
        </p>
      </header>

      {typeof error === "string" && <Notice tone="error">{error}</Notice>}

      {cart.items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line px-6 py-16 text-center">
          <ShoppingBag className="mx-auto size-10 text-fog" aria-hidden="true" />
          <p className="mt-4 text-lg font-semibold" role="status">
            Your cart is empty.
          </p>
          <p className="mt-2 text-sm text-mute">Find your gear in the shop and add it here.</p>
          <ButtonLink href="/shop" variant="ink" className="mt-6">
            Go to the shop
          </ButtonLink>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <ul className="divide-y divide-line rounded-3xl border border-line bg-chalk">
            {cart.items.map((item) => (
              <Line key={item.variantId} item={item} />
            ))}
          </ul>

          <aside
            aria-label="Order total"
            className="space-y-4 rounded-3xl border border-line bg-chalk p-6 lg:sticky lg:top-24"
          >
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-mute">Items</dt>
                <dd className="tabular-nums">{cart.count}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-mute">Delivery</dt>
                <dd>Free</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-3 text-lg font-semibold">
                <dt>Total</dt>
                <dd className="font-mono tabular-nums">{formatPrice(cart.total)}</dd>
              </div>
            </dl>
            {cart.ready ? (
              <ButtonLink href="/checkout" variant="ink" className="w-full">
                Go to checkout
              </ButtonLink>
            ) : (
              <>
                <Notice tone="error">
                  Some items are not available in the quantity you chose. Change or remove them.
                </Notice>
                <span className="block rounded-full bg-line py-3 text-center text-sm font-semibold text-mute">
                  Checkout unavailable
                </span>
              </>
            )}
            <Link href="/shop" className="block text-center text-sm font-medium text-mute hover:text-ink">
              Keep shopping
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}

function Line({ item }: { item: CartLine }) {
  const max = Math.min(item.stock, MAX_PER_ITEM);
  return (
    <li className="flex gap-4 p-4 sm:p-5">
      <Link
        href={`/shop/${item.productId}`}
        className="block size-24 shrink-0 overflow-hidden rounded-xl bg-ink sm:size-28"
      >
        {item.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt="" className="size-full object-cover" />
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={`/shop/${item.productId}`} className="font-semibold leading-snug hover:underline">
              {item.name}
            </Link>
            <p className="text-sm text-mute">
              {item.size} · {item.color}
            </p>
          </div>
          <p className="font-mono text-sm tabular-nums">{formatPrice(item.lineTotal)}</p>
        </div>

        {!item.available && (
          <p className="text-sm font-medium text-danger">
            {!item.onSale || item.stock === 0
              ? "No longer available. Remove it to check out."
              : `Only ${item.stock} left. Lower the quantity to check out.`}
          </p>
        )}

        <form action={updateCartAction} className="mt-auto flex items-center justify-between gap-3">
          <input type="hidden" name="variantId" value={item.variantId} />
          <input type="hidden" name="quantity" value={item.quantity} />
          <div
            className="flex items-center rounded-full border border-line"
            role="group"
            aria-label={`Quantity of ${item.name}`}
          >
            <button
              name="intent"
              value="decrease"
              className="grid size-9 place-items-center rounded-full hover:bg-paper disabled:text-fog"
              aria-label="One less"
              disabled={item.quantity <= 1}
            >
              <Minus className="size-4" aria-hidden="true" />
            </button>
            <span className="w-8 text-center text-sm font-semibold tabular-nums" aria-live="polite">
              {item.quantity}
            </span>
            <button
              name="intent"
              value="increase"
              className="grid size-9 place-items-center rounded-full hover:bg-paper disabled:text-fog"
              aria-label="One more"
              disabled={item.quantity >= max}
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
          </div>
          <span className="hidden text-xs text-mute sm:inline">{formatPrice(item.price)} each</span>
          <button
            name="intent"
            value="remove"
            className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-mute hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 className="size-4" aria-hidden="true" /> Remove
          </button>
        </form>
      </div>
    </li>
  );
}
