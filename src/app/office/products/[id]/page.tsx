import { ChevronLeft, EyeOff, Pencil, Power, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Notice } from "@/components/ui/notice";
import { cx } from "@/lib/cx";
import { formatDate } from "@/lib/dates";
import { formatPrice } from "@/lib/money";
import { stockMark, stockMarkLabels } from "@/lib/stock-mark";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { activeGroups, getManagedProduct, listGroups } from "@/server/modules/catalog/manage";
import { productStatusAction, variantStatusAction } from "../actions";
import { ProductForm } from "../product-form";
import { Pill } from "../section-tabs";
import { ConfirmButton } from "./confirm-button";
import { ThresholdForm } from "./threshold-form";
import { VariantForm } from "./variant-form";

export const metadata: Metadata = { title: "Edit product" };

const savedMessage: Record<string, string> = {
  created: "Product added. Now add its sizes and colours below.",
  product: "Changes saved.",
  activated: "The product is active and back in the store.",
  deactivated: "The product is inactive. Customers no longer see it; old orders still show it.",
  "variant-added": "Size added.",
  variant: "Size saved.",
  "variant-on": "Customers can choose this size again.",
  "variant-off": "This size is inactive. Customers can no longer choose it.",
};

const markTone = { OUT: "out", LOW: "low", IN: "ok" } as const;

/**
 * Manager Workflow 1 and 2 for one product: its details (FR-MGR-03), its sizes and colours
 * (FR-MGR-05, FR-MGR-06), its threshold and marks (FR-MGR-09, FR-MGR-10), and deactivating
 * or deleting it (FR-MGR-04).
 */
export default async function EditProductPage({ params, searchParams }: PageProps<"/office/products/[id]">) {
  await requirePermission(Permission.ManageCatalog);

  const [{ id }, query] = await Promise.all([params, searchParams]);
  const productId = /^\d{1,9}$/.test(id) ? Number(id) : null;
  const item = productId === null ? null : await getManagedProduct(productId);
  if (!item) notFound();

  const [active, allCategories, allSports] = await Promise.all([
    activeGroups(),
    listGroups("category"),
    listGroups("sport"),
  ]);
  // Keep the product's own category and sport in the lists even if they were deactivated since.
  const withCurrent = (list: { id: number; name: string }[], all: typeof allCategories, currentId: number) => {
    const current = all.find((g) => g.id === currentId);
    return current && !current.isActive ? [...list, { id: current.id, name: `${current.name} (inactive)` }] : list;
  };

  const editingId = typeof query.variant === "string" ? Number(query.variant) : null;
  const editing = item.variants.find((v) => v.variantId === editingId) ?? null;
  const saved = typeof query.saved === "string" ? savedMessage[query.saved] : undefined;
  const error = typeof query.error === "string" ? query.error : undefined;

  const live = item.variants.filter((v) => v.isActive);
  const counts = { OUT: 0, LOW: 0, IN: 0 };
  for (const v of live) counts[stockMark(v.stockQuantity, item.lowStockThreshold)]++;

  return (
    <div className="max-w-5xl space-y-8">
      <Link
        href="/office/products"
        className="inline-flex items-center gap-1 text-sm font-medium text-mute hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden="true" /> Products
      </Link>

      <header className="flex flex-wrap items-end justify-between gap-4 animate-rise">
        <div>
          <p className="eyebrow text-mute">Product #{item.productId}</p>
          <h1 className="display mt-3 text-5xl">{item.name}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-mute">
            {item.isActive ? <Pill tone="ok">Active</Pill> : <Pill tone="off">Inactive</Pill>}
            <span className="font-mono text-ink">{formatPrice(item.price)}</span>
            <span>· last changed {formatDate(item.updatedAt)}</span>
          </p>
        </div>
        {item.isActive && (
          <Link
            href={`/shop/${item.productId}`}
            className="rounded-full border border-line px-4 py-2 text-sm font-medium hover:bg-chalk"
          >
            See it in the store
          </Link>
        )}
      </header>

      {saved && <Notice tone="success">{saved}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      <section aria-labelledby="details-title" className="rounded-3xl border border-line bg-chalk p-6 sm:p-8">
        <h2 id="details-title" className="mb-6 text-xl font-bold">
          Details and price
        </h2>
        <ProductForm
          product={item}
          categories={withCurrent(active.categories, allCategories, item.categoryId)}
          sports={withCurrent(active.sports, allSports, item.sportId)}
        />
      </section>

      <section
        id="sizes"
        aria-labelledby="sizes-title"
        className="scroll-mt-24 rounded-3xl border border-line bg-chalk"
      >
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-6 py-5">
          <div>
            <h2 id="sizes-title" className="text-xl font-bold">
              Sizes, colours and stock
            </h2>
            <p className="text-sm text-mute">
              {live.length} active · {counts.OUT} out of stock · {counts.LOW} low · {counts.IN} in stock
            </p>
          </div>
        </div>

        {item.variants.length === 0 ? (
          <p className="px-6 py-8 text-sm text-mute" role="status">
            No sizes yet. Customers cannot buy this product until it has at least one active size.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-mute">
                  <th scope="col" className="px-6 py-3 font-medium">
                    Size
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    Colour
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    SKU
                  </th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">
                    Quantity
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    Mark
                  </th>
                  <th scope="col" className="px-6 py-3 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {item.variants.map((v) => {
                  const mark = stockMark(v.stockQuantity, item.lowStockThreshold);
                  return (
                    <tr
                      key={v.variantId}
                      className={cx(!v.isActive && "text-mute", v.variantId === editing?.variantId && "bg-lime-soft")}
                    >
                      <td className="px-6 py-3 font-semibold">{v.size}</td>
                      <td className="px-3 py-3">{v.color}</td>
                      <td className="px-3 py-3 font-mono text-xs">{v.sku}</td>
                      <td className="px-3 py-3 text-right font-mono">{v.stockQuantity}</td>
                      <td className="px-3 py-3">
                        {v.isActive ? (
                          <Pill tone={markTone[mark]}>{stockMarkLabels[mark]}</Pill>
                        ) : (
                          <Pill tone="off">Inactive</Pill>
                        )}
                      </td>
                      <td className="px-6 py-2">
                        <form action={variantStatusAction} className="flex justify-end gap-1">
                          <input type="hidden" name="productId" value={item.productId} />
                          <input type="hidden" name="variantId" value={v.variantId} />
                          <Link
                            href={`/office/products/${item.productId}?variant=${v.variantId}#variant-form`}
                            className="flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium hover:bg-paper"
                            aria-label={`Edit size ${v.size}, ${v.color}`}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" /> Edit
                          </Link>
                          <button
                            name="intent"
                            value={v.isActive ? "deactivate" : "activate"}
                            className="flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium text-mute hover:bg-paper hover:text-ink"
                            aria-label={`${v.isActive ? "Deactivate" : "Activate"} size ${v.size}, ${v.color}`}
                          >
                            {v.isActive ? (
                              <EyeOff className="size-3.5" aria-hidden="true" />
                            ) : (
                              <Power className="size-3.5" aria-hidden="true" />
                            )}
                            {v.isActive ? "Deactivate" : "Activate"}
                          </button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div id="variant-form" className="scroll-mt-24 border-t border-line px-6 py-6">
          <h3 className="mb-4 font-bold">
            {editing ? `Edit size ${editing.size}, ${editing.color}` : "Add a size and colour"}
          </h3>
          <VariantForm key={editing?.variantId ?? "new"} productId={item.productId} editing={editing} />
          <p className="mt-4 text-xs text-mute">
            A change of quantity is recorded in the audit log with your name, and closes any open low-stock alert for
            that size.
          </p>
        </div>
      </section>

      <section aria-labelledby="threshold-title" className="rounded-3xl border border-line bg-chalk p-6 sm:p-8">
        <h2 id="threshold-title" className="text-xl font-bold">
          Low-stock threshold
        </h2>
        <p className="mt-1 mb-5 text-sm text-mute">
          Sizes with {item.lowStockThreshold} or fewer units are marked Low stock; zero is Out of stock. It applies to
          every size and colour of this product.
        </p>
        <ThresholdForm productId={item.productId} threshold={item.lowStockThreshold} />
      </section>

      <section aria-labelledby="status-title" className="rounded-3xl border border-line bg-chalk p-6 sm:p-8">
        <h2 id="status-title" className="text-xl font-bold">
          {item.isActive ? "Remove from the store" : "Bring back to the store"}
        </h2>
        <p className="mt-1 text-sm text-mute">
          {item.orderLines > 0
            ? `This product appears in ${item.orderLines} order line${item.orderLines === 1 ? "" : "s"}, so it can only be deactivated, never deleted. The orders keep showing it.`
            : "This product has never been ordered. You can deactivate it, or delete it for good."}
        </p>
        <form action={productStatusAction} className="mt-5 flex flex-wrap gap-2">
          <input type="hidden" name="productId" value={item.productId} />
          <button
            name="intent"
            value={item.isActive ? "deactivate" : "activate"}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-ink/80 px-5 text-sm font-semibold hover:bg-ink hover:text-chalk"
          >
            {item.isActive ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Power className="size-4" aria-hidden="true" />
            )}
            {item.isActive ? "Deactivate product" : "Activate product"}
          </button>
          <ConfirmButton
            name="intent"
            value="delete"
            message={`Delete ${item.name} and all its sizes for good?`}
            className="inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold text-danger hover:bg-danger-soft"
          >
            <Trash2 className="size-4" aria-hidden="true" /> Delete product
          </ConfirmButton>
        </form>
      </section>
    </div>
  );
}
