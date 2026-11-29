import type { Metadata } from "next";
import { z } from "zod";
import { Button, ButtonLink } from "@/components/ui/button";
import { cx } from "@/lib/cx";
import { can, requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { listStock, stockFilterOptions, stockStatuses } from "@/server/modules/inventory/queries";
import { adjustStockAction, sendLowStockAlertAction } from "./actions";
import { AdjustStockForm } from "./adjust-stock-form";
import { SendAlertForm } from "./send-alert-form";
import { filterControlClass, filterFieldClass } from "../filter-styles";

export const metadata: Metadata = { title: "Stock" };

const positiveNumber = z
  .string()
  .regex(/^[0-9]+$/)
  .transform(Number)
  .pipe(z.number().int().min(1).max(2_147_483_647))
  .optional()
  .catch(undefined);
const filtersSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  status: z.enum(stockStatuses).optional().catch(undefined),
  category: positiveNumber,
  sport: positiveNumber,
  page: positiveNumber,
});

const statuses = {
  out: { label: "Out of stock", style: "bg-danger-soft text-danger" },
  low: { label: "Low stock", style: "bg-lime-soft text-ink" },
  "in-stock": { label: "In stock", style: "bg-ok-soft text-ok" },
};

function pageHref(filters: z.infer<typeof filtersSchema>, page: number) {
  const params = new URLSearchParams({ page: String(page) });
  for (const key of ["q", "status", "category", "sport"] as const) {
    const value = filters[key];
    if (value) params.set(key, String(value));
  }
  return `/office/stock?${params}`;
}

export default async function StockPage({ searchParams }: PageProps<"/office/stock">) {
  const viewer = await requirePermission(Permission.ViewStock);
  const canAdjust = can(viewer, Permission.AdjustStock);
  const canSendAlert = viewer.roleCode === "EMPLOYEE";
  const filters = filtersSchema.parse(await searchParams);
  const [{ rows, page, pages }, { categories, sports }] = await Promise.all([listStock(filters), stockFilterOptions()]);

  return (
    <div className="max-w-6xl space-y-8">
      <h1 className="display text-5xl sm:text-6xl">Stock</h1>

      <form
        className="grid items-end gap-3 rounded-2xl border border-line bg-chalk p-3 sm:grid-cols-2 xl:grid-cols-5"
        role="search"
      >
        <label className={filterFieldClass}>
          <span>Search</span>
          <input
            name="q"
            defaultValue={filters.q}
            maxLength={100}
            placeholder="Product name or SKU"
            className={filterControlClass}
          />
        </label>
        <label className={filterFieldClass}>
          <span>Status</span>
          <select name="status" defaultValue={filters.status ?? ""} className={filterControlClass}>
            <option value="">All statuses</option>
            {stockStatuses.map((status) => (
              <option key={status} value={status}>
                {statuses[status].label}
              </option>
            ))}
          </select>
        </label>
        {(
          [
            { key: "category", label: "Category", allLabel: "All categories", options: categories },
            { key: "sport", label: "Sport", allLabel: "All sports", options: sports },
          ] as const
        ).map(({ key, label, allLabel, options }) => (
          <label key={key} className={filterFieldClass}>
            <span>{label}</span>
            <select name={key} defaultValue={filters[key] ?? ""} className={filterControlClass}>
              <option value="">{allLabel}</option>
              {options.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="ink">
            Apply
          </Button>
          {(filters.q || filters.status || filters.category || filters.sport) && (
            <ButtonLink href="/office/stock" variant="ghost">
              Clear
            </ButtonLink>
          )}
        </div>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line px-6 py-16 text-center">
          {filters.status === "low" ? "No low-stock products match these filters." : "No stock matches these filters."}
        </p>
      ) : (
        <div className="min-w-0 overflow-x-auto rounded-3xl border border-line bg-chalk">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-mute">
              <tr>
                {["Product", "SKU", "Size", "Colour", "Quantity", "Status", ...(canAdjust ? ["Adjustment"] : [])].map(
                  (label) => (
                    <th key={label} scope="col" className={cx("px-5 py-3", label === "Quantity" && "text-right")}>
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr key={row.variantId} className="align-top">
                  <th scope="row" className="px-5 py-4">
                    {row.productName}
                  </th>
                  <td className="whitespace-nowrap px-5 py-4">{row.sku}</td>
                  <td className="px-5 py-4">{row.size}</td>
                  <td className="px-5 py-4">{row.colour}</td>
                  <td className="px-5 py-4 text-right tabular-nums">{row.quantity}</td>
                  <td className="px-5 py-4">
                    <span
                      className={cx(
                        "inline-block rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
                        statuses[row.status].style,
                      )}
                    >
                      {statuses[row.status].label}
                    </span>
                    {canSendAlert && (row.status !== "in-stock" || row.hasOpenAlert) ? (
                      <SendAlertForm
                        sku={row.sku}
                        alreadyOpen={row.hasOpenAlert}
                        action={sendLowStockAlertAction.bind(null, row.variantId)}
                      />
                    ) : (
                      row.hasOpenAlert && <p className="mt-2 text-xs font-medium text-mute">Alert already open</p>
                    )}
                  </td>
                  {canAdjust && (
                    <td className="px-5 py-4">
                      <AdjustStockForm
                        variantId={row.variantId}
                        sku={row.sku}
                        action={adjustStockAction.bind(null, { variantId: row.variantId, expectedStock: row.quantity })}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <nav aria-label="Stock pages" className="grid grid-cols-3 items-center text-sm">
          {page > 1 && (
            <ButtonLink href={pageHref(filters, page - 1)} variant="ghost" className="justify-self-start">
              Previous
            </ButtonLink>
          )}
          <span className="col-start-2 text-center text-mute">
            Page {page} of {pages}
          </span>
          {page < pages && (
            <ButtonLink href={pageHref(filters, page + 1)} variant="ghost" className="col-start-3 justify-self-end">
              Next
            </ButtonLink>
          )}
        </nav>
      )}
    </div>
  );
}
