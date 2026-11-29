import { ImageOff, PackagePlus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { ButtonLink } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { cx } from "@/lib/cx";
import { formatPrice } from "@/lib/money";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { activeGroups, listManagedProducts, productStatuses } from "@/server/modules/catalog/manage";
import { Pill, SectionTabs } from "./section-tabs";

export const metadata: Metadata = { title: "Products" };

const id = z.coerce.number().int().positive().optional().catch(undefined);
const filtersSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  status: z.enum(productStatuses).optional().catch(undefined),
  category: id,
  sport: id,
  deleted: z.string().max(120).optional().catch(undefined),
});

const statusLabels = { all: "All", active: "Active", inactive: "Inactive" } as const;

/** Manager Workflow 1: every product, active or not, with price, threshold and stock marks (FR-MGR-02 to 04). */
export default async function ProductsPage({ searchParams }: PageProps<"/office/products">) {
  await requirePermission(Permission.ManageCatalog);

  const filters = filtersSchema.parse(await searchParams);
  const status = filters.status ?? "all";
  const [rows, groups] = await Promise.all([
    listManagedProducts({ search: filters.q, status, categoryId: filters.category, sportId: filters.sport }),
    activeGroups(),
  ]);
  const filtered = Boolean(filters.q || filters.category || filters.sport || status !== "all");

  const hrefFor = (next: string) => {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.category) params.set("category", String(filters.category));
    if (filters.sport) params.set("sport", String(filters.sport));
    if (next !== "all") params.set("status", next);
    const query = params.toString();
    return query ? `/office/products?${query}` : "/office/products";
  };

  return (
    <div className="max-w-6xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 animate-rise">
        <div>
          <p className="eyebrow text-mute">Catalogue</p>
          <h1 className="display mt-3 text-5xl sm:text-6xl">Products</h1>
          <p className="mt-3 max-w-xl text-mute">
            Prices, sizes and colours, and the low-stock threshold of every product. Inactive products stay in old
            orders but leave the store.
          </p>
        </div>
        <ButtonLink href="/office/products/new" variant="ink">
          <PackagePlus className="size-4" aria-hidden="true" /> Add product
        </ButtonLink>
      </header>

      <SectionTabs active="products" />

      {filters.deleted && <Notice tone="success">{filters.deleted} was deleted.</Notice>}

      <form
        role="search"
        className="grid gap-3 rounded-2xl border border-line bg-chalk p-3 sm:grid-cols-[minmax(0,1fr)_11rem_11rem_auto]"
      >
        {status !== "all" && <input type="hidden" name="status" value={status} />}
        <label className="relative">
          <span className="sr-only">Search products</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-fog"
            aria-hidden="true"
          />
          <input
            name="q"
            defaultValue={filters.q}
            placeholder="Product name or brand"
            className={cx(inputClass, "pl-11")}
          />
        </label>
        <label>
          <span className="sr-only">Category</span>
          <select name="category" defaultValue={filters.category ?? ""} className={inputClass}>
            <option value="">Any category</option>
            {groups.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Sport</span>
          <select name="sport" defaultValue={filters.sport ?? ""} className={inputClass}>
            <option value="">Any sport</option>
            {groups.sports.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <button className="h-12 rounded-xl bg-ink px-5 text-sm font-semibold text-chalk hover:bg-ink-3">Search</button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filter by status" className="flex gap-1 text-sm">
          {productStatuses.map((value) => (
            <Link
              key={value}
              href={hrefFor(value)}
              aria-current={status === value ? "true" : undefined}
              className={cx(
                "rounded-full px-3.5 py-1.5 font-medium",
                status === value ? "bg-ink text-chalk" : "text-mute hover:bg-chalk hover:text-ink",
              )}
            >
              {statusLabels[value]}
            </Link>
          ))}
        </nav>
        <p className="text-sm text-mute" role="status">
          {rows.length} product{rows.length === 1 ? "" : "s"}
          {filtered && (
            <>
              {" · "}
              <Link href="/office/products" className="font-medium text-ink underline underline-offset-4">
                Clear filters
              </Link>
            </>
          )}
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line px-6 py-12 text-center">
          <p className="font-semibold">No products found.</p>
          <p className="mt-1 text-sm text-mute">
            {filtered ? "Try another search or filter." : "Add the first product to start the catalogue."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-line bg-chalk">
          <table className="w-full min-w-[46rem] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-mute">
                <th scope="col" className="px-5 py-3 font-medium">
                  Product
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  Category · Sport
                </th>
                <th scope="col" className="px-3 py-3 text-right font-medium">
                  Price
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  Stock
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr key={row.productId} className={cx("hover:bg-paper/60", !row.isActive && "text-mute")}>
                  <td className="px-5 py-3">
                    <Link
                      href={`/office/products/${row.productId}`}
                      className="flex items-center gap-3 font-semibold text-ink hover:underline"
                    >
                      <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-paper">
                        {row.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={row.imageUrl} alt="" className="size-full object-cover" />
                        ) : (
                          <ImageOff className="size-4 text-fog" aria-hidden="true" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate">{row.name}</span>
                        {row.brand && <span className="block text-xs font-normal text-mute">{row.brand}</span>}
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-3">
                    {row.category}
                    {!row.categoryActive && " (inactive)"} · {row.sport}
                    {!row.sportActive && " (inactive)"}
                  </td>
                  <td className="px-3 py-3 text-right font-mono">{formatPrice(row.price)}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono">{row.totalStock}</span>
                      <span className="text-xs text-mute">
                        in {row.variants} size{row.variants === 1 ? "" : "s"}
                      </span>
                      {row.outOfStock > 0 && <Pill tone="out">{row.outOfStock} out</Pill>}
                      {row.lowStock > 0 && <Pill tone="low">{row.lowStock} low</Pill>}
                    </div>
                    <p className="text-xs text-fog">Low at {row.lowStockThreshold} or fewer</p>
                  </td>
                  <td className="px-5 py-3">
                    {row.isActive ? <Pill tone="ok">Active</Pill> : <Pill tone="off">Inactive</Pill>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
