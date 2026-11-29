import Link from "next/link";
import { formatPrice } from "@/lib/money";
import type { ProductCard as Card } from "@/server/modules/catalog/search";

export function ProductCard({ item, heading: Heading = "h2" }: { item: Card; heading?: "h2" | "h3" }) {
  return (
    <li>
      <Link
        href={`/shop/${item.productId}`}
        className="group block h-full overflow-hidden rounded-2xl border border-line bg-chalk transition hover:border-ink"
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-ink">
          {item.imageUrl ? (
            // Product images come from managers as plain URLs, so next/image's host list does not apply.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.imageUrl}
              alt=""
              className="size-full object-cover transition duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex size-full items-end p-4" aria-hidden="true">
              <span className="display text-4xl text-ink-3 transition group-hover:text-lime">{item.sport}</span>
            </div>
          )}
          {!item.inStock && (
            <span className="absolute top-3 left-3 rounded-full bg-chalk px-2.5 py-1 text-xs font-semibold text-danger">
              Out of stock
            </span>
          )}
        </div>
        <div className="space-y-1 p-4">
          <p className="eyebrow text-mute">{[item.brand, item.category].filter(Boolean).join(" · ")}</p>
          <Heading className="font-semibold leading-snug">{item.name}</Heading>
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-mono text-sm tabular-nums">{formatPrice(item.price)}</p>
            {item.colors > 1 && <p className="text-xs text-mute">Available in {item.colors} colours</p>}
          </div>
        </div>
      </Link>
    </li>
  );
}
