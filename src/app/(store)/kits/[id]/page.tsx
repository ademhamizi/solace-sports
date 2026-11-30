import { ChevronLeft, Search, ShoppingBag, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatPrice } from "@/lib/money";
import { getViewer, requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { parseCatalogQuery } from "@/server/modules/catalog/filters";
import { catalogFacets } from "@/server/modules/catalog/search";
import { getKit, KIT_NAME_MAX, type KitLine, type KitPickerRow, kitPicker } from "@/server/modules/kits/kits";
import { updateKitAction } from "../actions";

export const metadata: Metadata = { title: "Build your sports kit" };

const idOf = (value: string) => (/^\d{1,9}$/.test(value) ? Number(value) : null);

/** The kit builder: items, total, add to cart, and products to choose from (FR-CUS-42 to 45, FR-CUS-57). */
export default async function KitPage({ params, searchParams }: PageProps<"/kits/[id]">) {
  const id = idOf((await params).id);
  if (!(await getViewer())) redirect(`/login?next=/kits/${id ?? ""}`);
  const viewer = await requirePermission(Permission.PlaceOrders);

  const query = await searchParams;
  const search = parseCatalogQuery({ q: query.q, sport: query.sport });
  const [details, picker, facets] = await Promise.all([
    id ? getKit(viewer.accountId, id) : null,
    kitPicker(search),
    catalogFacets(),
  ]);
  if (!details) notFound();

  const keep = { q: search.q ?? "", sport: search.sport ? String(search.sport) : "" };
  const keepFields = (
    <>
      <input type="hidden" name="kitId" value={details.kitId} />
      <input type="hidden" name="q" value={keep.q} />
      <input type="hidden" name="sport" value={keep.sport} />
    </>
  );
  const count = details.items.length;

  return (
    <div className="space-y-8">
      <Link href="/kits" className="flex items-center gap-1 text-sm font-medium text-mute hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden="true" /> All kits
      </Link>

      <form action={updateKitAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        {keepFields}
        <label className="flex-1 space-y-2">
          <span className="eyebrow block text-mute">Kit name</span>
          <input
            name="name"
            defaultValue={details.name}
            maxLength={KIT_NAME_MAX}
            required
            aria-label="Kit name"
            className="display block h-14 w-full rounded-xl border border-line bg-chalk px-4 text-3xl"
          />
        </label>
        <SubmitButton name="intent" value="rename" variant="outline" pendingLabel="Saving…">
          Save name
        </SubmitButton>
      </form>

      {typeof query.error === "string" && <Notice tone="error">{query.error}</Notice>}
      {typeof query.notice === "string" && (
        <Notice tone="success">
          {query.notice}{" "}
          {query.notice.includes("cart") && (
            <Link href="/cart" className="font-semibold underline">
              View cart
            </Link>
          )}
        </Notice>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <section aria-labelledby="choose" className="space-y-4">
          <h2 id="choose" className="text-xl font-semibold">
            Choose products
          </h2>
          <form className="flex flex-col gap-2 sm:flex-row" role="search">
            <label className="relative flex-1">
              <span className="sr-only">Search products</span>
              <Search className="absolute top-3.5 left-3 size-5 text-mute" aria-hidden="true" />
              <input
                name="q"
                defaultValue={keep.q}
                placeholder="Search products"
                className="block h-12 w-full rounded-xl border border-line bg-chalk pr-3 pl-10"
              />
            </label>
            <label>
              <span className="sr-only">Sport</span>
              <select
                name="sport"
                defaultValue={keep.sport}
                className="block h-12 w-full rounded-xl border border-line bg-chalk px-3 sm:w-44"
              >
                <option value="">All sports</option>
                {facets.sports.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <button className="h-12 rounded-full bg-ink px-6 text-sm font-semibold text-chalk hover:bg-ink-3">
              Search
            </button>
          </form>

          {picker.rows.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-mute" role="status">
              No products found.
            </p>
          ) : (
            <ul className="divide-y divide-line rounded-3xl border border-line bg-chalk">
              {picker.rows.map((row) => (
                <PickerRow key={row.productId} row={row} keep={keepFields} />
              ))}
            </ul>
          )}
          {picker.total > picker.rows.length && (
            <p className="text-sm text-mute">
              Showing {picker.rows.length} of {picker.total}. Search or pick a sport to narrow the list.
            </p>
          )}
        </section>

        <aside
          aria-labelledby="in-kit"
          className="space-y-4 rounded-3xl border border-line bg-chalk p-5 lg:sticky lg:top-24"
        >
          <h2 id="in-kit" className="text-xl font-semibold">
            In this kit
          </h2>
          {count === 0 ? (
            <p className="text-sm text-mute" role="status">
              Your kit is empty. Add products from the list.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {details.items.map((item) => (
                <KitItem key={item.variantId} item={item} keep={keepFields} />
              ))}
            </ul>
          )}

          <div className="flex justify-between border-t border-line pt-3 text-lg font-semibold" aria-live="polite">
            <span>
              Total{" "}
              <span className="text-sm font-normal text-mute">
                ({count} {count === 1 ? "item" : "items"})
              </span>
            </span>
            <span className="font-mono tabular-nums">{formatPrice(details.total)}</span>
          </div>

          {count > 0 && !details.ready && (
            <Notice tone="error">Some items are out of stock. Remove them to add the kit to your cart.</Notice>
          )}

          <form action={updateKitAction} className="space-y-2">
            {keepFields}
            <SubmitButton
              name="intent"
              value="cart"
              variant="ink"
              className="w-full"
              disabled={!details.ready}
              pendingLabel="Adding…"
            >
              <ShoppingBag className="size-4" aria-hidden="true" /> Add kit to cart
            </SubmitButton>
            <button
              name="intent"
              value="delete"
              className="flex w-full items-center justify-center gap-1.5 rounded-full py-2 text-sm font-medium text-mute hover:bg-danger-soft hover:text-danger"
            >
              <Trash2 className="size-4" aria-hidden="true" /> Delete kit
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}

function PickerRow({ row, keep }: { row: KitPickerRow; keep: React.ReactNode }) {
  const inStock = row.variants.filter((v) => v.stock > 0);
  return (
    <li className="flex gap-4 p-4">
      <Link href={`/shop/${row.productId}`} className="block size-16 shrink-0 overflow-hidden rounded-xl bg-ink">
        {row.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.imageUrl} alt="" className="size-full object-cover" />
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={`/shop/${row.productId}`} className="font-semibold leading-snug hover:underline">
              {row.name}
            </Link>
            <p className="text-sm text-mute">{[row.brand, row.sport].filter(Boolean).join(" · ")}</p>
          </div>
          <p className="font-mono text-sm tabular-nums">{formatPrice(row.price)}</p>
        </div>
        {inStock.length === 0 ? (
          <p className="text-sm font-medium text-danger">Out of stock</p>
        ) : (
          <form action={updateKitAction} className="flex flex-wrap items-center gap-2">
            {keep}
            <label className="sr-only" htmlFor={`pick-${row.productId}`}>
              Size and colour of {row.name}
            </label>
            <select
              id={`pick-${row.productId}`}
              name="variantId"
              defaultValue={row.variants.length === 1 ? row.variants[0].variantId : ""}
              required
              className="h-10 min-w-40 rounded-xl border border-line bg-chalk px-3 text-sm"
            >
              <option value="" disabled>
                Choose size and colour
              </option>
              {row.variants.map((v) => (
                <option key={v.variantId} value={v.variantId} disabled={v.stock === 0}>
                  {v.size} · {v.color}
                  {v.stock === 0 ? " (out of stock)" : ""}
                </option>
              ))}
            </select>
            <SubmitButton name="intent" value="add" variant="outline" className="h-10 px-4" pendingLabel="Adding…">
              Add to kit
            </SubmitButton>
          </form>
        )}
      </div>
    </li>
  );
}

function KitItem({ item, keep }: { item: KitLine; keep: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 py-3">
      <div className="min-w-0 flex-1">
        <Link href={`/shop/${item.productId}`} className="text-sm font-semibold leading-snug hover:underline">
          {item.name}
        </Link>
        <p className="text-xs text-mute">
          {item.size} · {item.color}
        </p>
        {!item.available && <p className="text-xs font-medium text-danger">Out of stock</p>}
      </div>
      <p className="font-mono text-sm tabular-nums">{formatPrice(item.lineTotal)}</p>
      <form action={updateKitAction}>
        {keep}
        <input type="hidden" name="variantId" value={item.variantId} />
        <button
          name="intent"
          value="remove"
          aria-label={`Remove ${item.name} from the kit`}
          className="grid size-8 place-items-center rounded-full text-mute hover:bg-danger-soft hover:text-danger"
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      </form>
    </li>
  );
}
