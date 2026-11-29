import { ChevronDown, ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { cx } from "@/lib/cx";
import { formatPrice } from "@/lib/money";
import { genders } from "@/server/db/schema";
import {
  type CatalogQuery,
  genderLabels,
  parseCatalogQuery,
  sortLabels,
  sortOptions,
} from "@/server/modules/catalog/filters";
import { type CatalogFacets, catalogFacets, listProducts } from "@/server/modules/catalog/search";
import { ProductCard } from "./product-card";

export const metadata: Metadata = { title: "Shop" };

function hrefWith(query: CatalogQuery, changes: Partial<CatalogQuery>) {
  const merged = { ...query, page: undefined, ...changes };
  const params = new URLSearchParams(
    Object.entries(merged).flatMap(([key, value]) => (value === undefined ? [] : [[key, String(value)]])),
  );
  const search = params.toString();
  return search ? `/shop?${search}` : "/shop";
}

/** The filters in use, each with a link that removes it. */
function activeFilters(query: CatalogQuery, facets: CatalogFacets) {
  const nameOf = (list: { id: number; name: string }[], id?: number) => list.find((item) => item.id === id)?.name;
  const price =
    query.min !== undefined && query.max !== undefined
      ? `${formatPrice(Math.min(query.min, query.max))} to ${formatPrice(Math.max(query.min, query.max))}`
      : query.min !== undefined
        ? `From ${formatPrice(query.min)}`
        : query.max !== undefined
          ? `Up to ${formatPrice(query.max)}`
          : undefined;

  const all: { label?: string; clear: CatalogQuery }[] = [
    { label: query.q && `“${query.q}”`, clear: { q: undefined } },
    { label: nameOf(facets.categories, query.category), clear: { category: undefined } },
    { label: nameOf(facets.sports, query.sport), clear: { sport: undefined } },
    { label: query.gender && genderLabels[query.gender], clear: { gender: undefined } },
    { label: query.brand, clear: { brand: undefined } },
    { label: query.size && `Size ${query.size}`, clear: { size: undefined } },
    { label: query.color, clear: { color: undefined } },
    { label: price, clear: { min: undefined, max: undefined } },
  ];
  return all.filter((filter): filter is { label: string; clear: CatalogQuery } => Boolean(filter.label));
}

export default async function ShopPage({ searchParams }: PageProps<"/shop">) {
  const query = parseCatalogQuery(await searchParams);
  // Without a search or a chosen order, the shop is shown in sections: by sport, or by type inside one sport.
  const grouped = !query.q && !query.sort;
  const [result, facets] = await Promise.all([
    grouped ? listProducts({ ...query, page: 1 }, 1000) : listProducts(query),
    catalogFacets(),
  ]);
  const filters = activeFilters(query, facets);
  const sections = grouped ? groupBy(result.rows, (row) => (query.sport ? row.category : row.sport)) : [];

  const sportName = facets.sports.find((s) => s.id === query.sport)?.name;
  const categoryName = facets.categories.find((c) => c.id === query.category)?.name;
  const title = [sportName, categoryName].filter(Boolean).join(" ") || "All products";

  return (
    <div className="space-y-8">
      <header className="animate-rise">
        <p className="eyebrow text-mute">Shop</p>
        <h1 className="display mt-3 text-5xl sm:text-6xl">{title}</h1>
        <p className="mt-3 text-mute">
          {result.total} {result.total === 1 ? "product" : "products"}
        </p>
      </header>

      <nav aria-label="Browse by sport" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ul className="flex gap-2">
          <li>
            <Chip href={hrefWith(query, { sport: undefined })} active={!query.sport}>
              All sports
            </Chip>
          </li>
          {facets.sports.map((s) => (
            <li key={s.id}>
              <Chip href={hrefWith(query, { sport: s.id })} active={query.sport === s.id}>
                {s.name}
              </Chip>
            </li>
          ))}
        </ul>
      </nav>

      <form action="/shop" className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
        {query.sport && <input type="hidden" name="sport" value={query.sport} />}

        <div role="search" className="flex gap-2 lg:col-span-2">
          <label className="relative flex-1">
            <span className="sr-only">Search products</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-fog"
              aria-hidden="true"
            />
            <input
              type="search"
              name="q"
              defaultValue={query.q}
              placeholder="Search by product name or brand"
              className={cx(inputClass, "pl-11")}
            />
          </label>
          <button className="h-12 rounded-xl bg-ink px-6 text-sm font-semibold text-chalk hover:bg-ink-3">
            Search
          </button>
        </div>

        {/* On phones the filters fold away behind one button so the products come first. */}
        <div className="rounded-2xl border border-line bg-chalk">
          {/* No name, so the toggle is never sent with the filters. */}
          <input type="checkbox" id="show-filters" className="peer sr-only" defaultChecked={filters.length > 0} />
          <label
            htmlFor="show-filters"
            className="flex cursor-pointer items-center justify-between rounded-2xl p-4 text-sm font-semibold peer-focus-visible:ring-2 peer-focus-visible:ring-ink lg:hidden [&_.chevron]:transition peer-checked:[&_.chevron]:rotate-180"
          >
            <span className="flex items-center gap-2">
              <SlidersHorizontal className="size-4" aria-hidden="true" /> Filters and sorting
              {filters.length > 0 && <span className="rounded-full bg-lime px-2 text-xs">{filters.length}</span>}
            </span>
            <ChevronDown className="chevron size-4" aria-hidden="true" />
          </label>
          <aside aria-label="Filters" className="hidden space-y-4 p-4 pt-0 peer-checked:block lg:block lg:pt-4">
            <Select name="sort" label="Sort by" value={query.sort} any="By sport and type">
              {sortOptions.map((option) => (
                <option key={option} value={option}>
                  {sortLabels[option]}
                </option>
              ))}
            </Select>
            <Select name="category" label="Category" value={query.category} any="All categories">
              {facets.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select name="gender" label="Gender" value={query.gender} any="Everyone">
              {genders.map((g) => (
                <option key={g} value={g}>
                  {genderLabels[g]}
                </option>
              ))}
            </Select>
            <Select name="brand" label="Brand" value={query.brand} any="All brands">
              {facets.brands.map((brand) => (
                <option key={brand}>{brand}</option>
              ))}
            </Select>
            <div className="grid grid-cols-2 gap-3">
              <Select name="size" label="Size" value={query.size} any="Any">
                {facets.sizes.map((size) => (
                  <option key={size}>{size}</option>
                ))}
              </Select>
              <Select name="color" label="Colour" value={query.color} any="Any">
                {facets.colors.map((color) => (
                  <option key={color}>{color}</option>
                ))}
              </Select>
            </div>
            <fieldset>
              <legend className="text-sm font-semibold">Price ($)</legend>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <label>
                  <span className="sr-only">Lowest price</span>
                  <input
                    type="number"
                    name="min"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    placeholder="Min"
                    defaultValue={query.min}
                    className={inputClass}
                  />
                </label>
                <label>
                  <span className="sr-only">Highest price</span>
                  <input
                    type="number"
                    name="max"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    placeholder="Max"
                    defaultValue={query.max}
                    className={inputClass}
                  />
                </label>
              </div>
            </fieldset>
            <button className="h-11 w-full rounded-xl bg-lime text-sm font-semibold text-ink hover:bg-ink hover:text-lime">
              Apply filters
            </button>
          </aside>
        </div>

        <section aria-label="Products" className="space-y-5">
          {filters.length > 0 && (
            <ul className="flex flex-wrap items-center gap-2" aria-label="Filters in use">
              {filters.map((filter) => (
                <li key={filter.label}>
                  <Link
                    href={hrefWith(query, filter.clear)}
                    className="flex items-center gap-1.5 rounded-full border border-line bg-chalk py-1.5 pr-2.5 pl-3.5 text-sm hover:border-ink"
                    aria-label={`Remove filter ${filter.label}`}
                  >
                    {filter.label} <X className="size-3.5" aria-hidden="true" />
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/shop" className="px-2 text-sm font-medium text-mute hover:text-ink">
                  Clear all
                </Link>
              </li>
            </ul>
          )}

          {result.rows.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-line px-6 py-16 text-center">
              <p className="text-lg font-semibold" role="status">
                No products found.
              </p>
              <p className="mt-2 text-sm text-mute">Try another name, or remove a filter.</p>
              <ButtonLink href="/shop" variant="outline" className="mt-5 h-10">
                Show all products
              </ButtonLink>
            </div>
          ) : grouped ? (
            <div className="space-y-12">
              {sections.map(([heading, items]) => (
                <section key={heading} aria-label={heading} className="space-y-4">
                  <div className="flex items-baseline justify-between gap-3 border-b border-line pb-3">
                    <h2 className="display text-3xl">{heading}</h2>
                    <span className="font-mono text-xs text-mute">
                      {items.length} {items.length === 1 ? "product" : "products"}
                    </span>
                  </div>
                  <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {items.map((item) => (
                      <ProductCard key={item.productId} item={item} heading="h3" />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {result.rows.map((item) => (
                <ProductCard key={item.productId} item={item} />
              ))}
            </ul>
          )}

          {!grouped && result.pages > 1 && (
            <nav aria-label="Pages" className="flex items-center justify-between text-sm">
              <PageLink href={hrefWith(query, { page: result.page - 1 })} disabled={result.page <= 1}>
                <ChevronLeft className="size-4" aria-hidden="true" /> Previous
              </PageLink>
              <span className="font-mono text-xs text-mute">
                Page {result.page} of {result.pages}
              </span>
              <PageLink href={hrefWith(query, { page: result.page + 1 })} disabled={result.page >= result.pages}>
                Next <ChevronRight className="size-4" aria-hidden="true" />
              </PageLink>
            </nav>
          )}
        </section>
      </form>
    </div>
  );
}

/** Keeps the rows' order; the list arrives sorted by sport, then category. */
function groupBy<T>(rows: T[], key: (row: T) => string) {
  const groups = new Map<string, T[]>();
  for (const row of rows) groups.set(key(row), [...(groups.get(key(row)) ?? []), row]);
  return [...groups];
}

function Chip({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cx(
        "block whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold transition",
        active ? "border-ink bg-ink text-lime" : "border-line bg-chalk hover:border-ink",
      )}
    >
      {children}
    </Link>
  );
}

function Select({
  name,
  label,
  value,
  any,
  children,
}: {
  name: string;
  label: string;
  value?: string | number;
  any?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-2">
      <span className="block text-sm font-semibold">{label}</span>
      <select name={name} defaultValue={value ?? ""} className={cx(inputClass, "px-3")}>
        {any && <option value="">{any}</option>}
        {children}
      </select>
    </label>
  );
}

function PageLink({ href, disabled, children }: { href: string; disabled: boolean; children: ReactNode }) {
  if (disabled) return <span className="flex items-center gap-1 text-fog">{children}</span>;
  return (
    <Link href={href} className="flex items-center gap-1 rounded-full px-3 py-2 font-medium hover:bg-chalk">
      {children}
    </Link>
  );
}
