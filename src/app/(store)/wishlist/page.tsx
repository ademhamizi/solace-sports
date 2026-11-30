import { Heart, ShoppingBag, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatPrice } from "@/lib/money";
import { getViewer, requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { getWishlist, type WishlistEntry } from "@/server/modules/wishlist/wishlist";
import { updateWishlistAction } from "./actions";

export const metadata: Metadata = { title: "Wishlist" };

/** The wishlist (FR-CUS-21 to FR-CUS-23). */
export default async function WishlistPage({ searchParams }: PageProps<"/wishlist">) {
  if (!(await getViewer())) redirect("/login?next=/wishlist");
  const viewer = await requirePermission(Permission.PlaceOrders);
  const [items, { notice, error }] = await Promise.all([getWishlist(viewer.accountId), searchParams]);

  return (
    <div className="space-y-8">
      <header>
        <p className="eyebrow text-mute">Saved for later</p>
        <h1 className="display mt-3 text-5xl">Wishlist</h1>
        <p className="mt-3 text-mute">
          {items.length} {items.length === 1 ? "product" : "products"}
        </p>
      </header>

      {typeof error === "string" && <Notice tone="error">{error}</Notice>}
      {typeof notice === "string" && (
        <Notice tone="success">
          {notice}{" "}
          {notice.includes("cart") && (
            <Link href="/cart" className="font-semibold underline">
              View cart
            </Link>
          )}
        </Notice>
      )}

      {items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line px-6 py-16 text-center">
          <Heart className="mx-auto size-10 text-fog" aria-hidden="true" />
          <p className="mt-4 text-lg font-semibold" role="status">
            Your wishlist is empty.
          </p>
          <p className="mt-2 text-sm text-mute">Save products from the shop to find them here later.</p>
          <ButtonLink href="/shop" variant="ink" className="mt-6">
            Go to the shop
          </ButtonLink>
        </div>
      ) : (
        <ul className="divide-y divide-line rounded-3xl border border-line bg-chalk">
          {items.map((item) => (
            <Entry key={item.productId} item={item} />
          ))}
        </ul>
      )}
    </div>
  );
}

function Entry({ item }: { item: WishlistEntry }) {
  const firstInStock = item.variants.find((v) => v.stock > 0);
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
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={`/shop/${item.productId}`} className="font-semibold leading-snug hover:underline">
              {item.name}
            </Link>
            <p className="text-sm text-mute">{[item.brand, item.sport].filter(Boolean).join(" · ")}</p>
          </div>
          <p className="font-mono text-sm tabular-nums">{formatPrice(item.price)}</p>
        </div>

        {!item.available ? (
          <p className="text-sm font-medium text-danger">No longer available.</p>
        ) : !item.inStock ? (
          <p className="text-sm font-medium text-danger">Out of stock in every size and colour.</p>
        ) : null}

        <form action={updateWishlistAction} className="mt-auto flex flex-wrap items-center gap-3">
          <input type="hidden" name="productId" value={item.productId} />
          {item.inStock && (
            <>
              <label className="sr-only" htmlFor={`variant-${item.productId}`}>
                Size and colour of {item.name}
              </label>
              <select
                id={`variant-${item.productId}`}
                name="variantId"
                defaultValue={item.variants.length === 1 ? firstInStock?.variantId : ""}
                required
                className="h-10 min-w-40 rounded-xl border border-line bg-chalk px-3 text-sm"
              >
                <option value="" disabled>
                  Choose size and colour
                </option>
                {item.variants.map((v) => (
                  <option key={v.variantId} value={v.variantId} disabled={v.stock === 0}>
                    {v.size} · {v.color}
                    {v.stock === 0 ? " (out of stock)" : ""}
                  </option>
                ))}
              </select>
              <SubmitButton name="intent" value="move" variant="ink" className="h-10" pendingLabel="Moving…">
                <ShoppingBag className="size-4" aria-hidden="true" /> Move to cart
              </SubmitButton>
            </>
          )}
          <button
            name="intent"
            value="remove"
            formNoValidate
            className="ml-auto flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-mute hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 className="size-4" aria-hidden="true" /> Remove
          </button>
        </form>
      </div>
    </li>
  );
}
