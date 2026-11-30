import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatPrice } from "@/lib/money";
import { getViewer } from "@/server/auth/current";
import { isStaff } from "@/server/auth/policy";
import { genderLabels } from "@/server/modules/catalog/filters";
import { getProduct } from "@/server/modules/catalog/product";
import { isInWishlist } from "@/server/modules/wishlist/wishlist";
import { AddToCart } from "./add-to-cart";
import { WishlistButton } from "./wishlist-button";

const idOf = (value: string) => (/^\d{1,9}$/.test(value) ? Number(value) : null);

export async function generateMetadata({ params }: PageProps<"/shop/[id]">): Promise<Metadata> {
  const id = idOf((await params).id);
  const item = id ? await getProduct(id) : null;
  return { title: item?.name ?? "Product not found" };
}

/** The product page (FR-CUS-14 to FR-CUS-16, FR-CUS-21). */
export default async function ProductPage({ params }: PageProps<"/shop/[id]">) {
  const id = idOf((await params).id);
  const [item, viewer] = await Promise.all([id ? getProduct(id) : null, getViewer()]);
  if (!item) notFound();

  const inStock = item.variants.some((v) => v.stock > 0);
  const role = !viewer ? "guest" : isStaff(viewer.roleCode) ? "staff" : "customer";
  const saved = role === "customer" && viewer ? await isInWishlist(viewer.accountId, item.productId) : false;

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-mute">
        <Link href="/shop" className="flex items-center gap-1 font-medium hover:text-ink">
          <ChevronLeft className="size-4" aria-hidden="true" /> Shop
        </Link>
        <span aria-hidden="true">/</span>
        <Link href={`/shop?sport=${item.sportId}`} className="hover:text-ink">
          {item.sport}
        </Link>
        <span aria-hidden="true">/</span>
        <Link href={`/shop?sport=${item.sportId}&category=${item.categoryId}`} className="hover:text-ink">
          {item.category}
        </Link>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
        <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-line bg-ink">
          {item.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.imageUrl} alt={item.name} className="size-full object-cover" />
          ) : (
            <div className="flex size-full items-end p-6">
              <span className="display text-6xl text-ink-3">{item.sport}</span>
            </div>
          )}
          {!inStock && (
            <span className="absolute top-4 left-4 rounded-full bg-chalk px-3 py-1.5 text-sm font-semibold text-danger">
              Out of stock
            </span>
          )}
        </div>

        <div className="space-y-6">
          <header className="space-y-2">
            <p className="eyebrow text-mute">
              {[item.brand, item.category, item.gender && genderLabels[item.gender]].filter(Boolean).join(" · ")}
            </p>
            <h1 className="display text-4xl sm:text-5xl">{item.name}</h1>
            <p className="font-mono text-2xl tabular-nums">{formatPrice(item.price)}</p>
          </header>

          {item.description && <p className="leading-relaxed text-mute">{item.description}</p>}

          <AddToCart
            productId={item.productId}
            variants={item.variants}
            colors={item.colors}
            sizes={item.sizes}
            lowStock={Math.max(3, Math.min(item.lowStockThreshold, 5))}
            viewer={role}
          />

          <WishlistButton productId={item.productId} saved={saved} viewer={role} />

          <ul className="space-y-1 border-t border-line pt-5 text-sm text-mute">
            <li>Delivery to your door across Lebanon.</li>
            <li>Pay by card or cash on delivery.</li>
            <li>
              Questions?{" "}
              <Link href="/contact" className="font-semibold text-ink underline">
                Contact us
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
