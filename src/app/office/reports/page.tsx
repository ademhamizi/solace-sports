import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Notice } from "@/components/ui/notice";
import { cx } from "@/lib/cx";
import { formatDate } from "@/lib/dates";
import { formatPrice } from "@/lib/money";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import {
  type DateRange,
  type LowStockRow,
  lowStockReport,
  type PeriodReport as PeriodReportData,
  type ProductSalesRow,
  readRange,
  salesByPeriod,
  salesByProduct,
  salesBySport,
  type SportSalesRow,
} from "@/server/modules/reports/sales";
import { Pill } from "../products/section-tabs";
import { filterControlClass, filterFieldClass } from "../filter-styles";

export const metadata: Metadata = { title: "Sales reports" };

const reports = [
  { key: "period", label: "By period" },
  { key: "product", label: "By product" },
  { key: "sport", label: "By sport" },
  { key: "low-stock", label: "Low stock" },
] as const;
type ReportKey = (typeof reports)[number]["key"];

const isReport = (value: unknown): value is ReportKey => reports.some((r) => r.key === value);

/** "2026-11-05" as "5 Nov 2026". Noon UTC is the same calendar day in Beirut. */
const showDay = (key: string) => formatDate(new Date(`${key}T12:00:00Z`));
const rangeText = (range: DateRange) =>
  range.from === range.to ? showDay(range.from) : `${showDay(range.from)} to ${showDay(range.to)}`;

/**
 * Manager reports (FR-MGR-18 to FR-MGR-22). Managers hold VIEW_SALES_REPORTS by role;
 * an employee sees this page only if a manager granted it.
 */
export default async function ReportsPage({ searchParams }: PageProps<"/office/reports">) {
  await requirePermission(Permission.ViewSalesReports);

  const params = await searchParams;
  const report: ReportKey = isReport(params.report) ? params.report : "period";
  const dated = report !== "low-stock";
  const range = readRange(params);
  const content = await loadReport(report, range);

  const hrefFor = (key: ReportKey) => {
    const query = new URLSearchParams({ report: key });
    if (key !== "low-stock" && range.ok) {
      query.set("from", range.range.from);
      query.set("to", range.range.to);
    }
    return `/office/reports?${query}`;
  };

  return (
    <div className="max-w-6xl space-y-8">
      <header className="animate-rise">
        <p className="eyebrow text-mute">Reports</p>
        <h1 className="display mt-3 text-5xl sm:text-6xl">Sales reports</h1>
        <p className="mt-3 max-w-2xl text-mute">
          Sales count every order that is not cancelled, at the price the customer paid. Refunds are not subtracted.
          Dates are Beirut days, and both the start and end dates are included.
        </p>
      </header>

      <nav
        aria-label="Reports"
        className="flex flex-wrap gap-1 rounded-full border border-line bg-chalk p-1 text-sm font-medium sm:w-fit"
      >
        {reports.map((r) => (
          <Link
            key={r.key}
            href={hrefFor(r.key)}
            aria-current={r.key === report ? "page" : undefined}
            className={cx(
              "rounded-full px-4 py-2 transition",
              r.key === report ? "bg-ink text-chalk" : "text-mute hover:bg-paper hover:text-ink",
            )}
          >
            {r.label}
          </Link>
        ))}
      </nav>

      {dated && (
        <form className="grid items-end gap-3 rounded-2xl border border-line bg-chalk p-3 sm:grid-cols-[1fr_1fr_auto]">
          <input type="hidden" name="report" value={report} />
          <label className={filterFieldClass}>
            <span>From</span>
            <input
              type="date"
              name="from"
              required
              defaultValue={range.ok ? range.range.from : range.from}
              className={filterControlClass}
            />
          </label>
          <label className={filterFieldClass}>
            <span>To</span>
            <input
              type="date"
              name="to"
              required
              defaultValue={range.ok ? range.range.to : range.to}
              className={filterControlClass}
            />
          </label>
          <button className="h-12 rounded-xl bg-ink px-5 text-sm font-semibold text-chalk hover:bg-ink-3">
            Show report
          </button>
        </form>
      )}

      {content}
    </div>
  );
}

function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-line px-6 py-12 text-center" role="status">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm text-mute">{children}</p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl border border-line bg-chalk p-6">
      <p className="text-sm text-mute">{label}</p>
      <p className="mt-2 font-mono text-3xl font-semibold">{value}</p>
    </div>
  );
}

const th = "px-3 py-3 font-medium";
const tableClass = "overflow-x-auto rounded-3xl border border-line bg-chalk";

const noSales = (range: DateRange) => (
  <Empty title={`No sales from ${rangeText(range)}.`}>
    No orders were placed in these dates, or all of them were cancelled. Try a wider date range.
  </Empty>
);

/** Fetches the chosen report here, so every component below is plain markup. */
async function loadReport(report: ReportKey, range: ReturnType<typeof readRange>): Promise<ReactNode> {
  if (report === "low-stock") return <LowStock rows={await lowStockReport()} />;
  if (!range.ok) return <Notice tone="error">{range.error}</Notice>;
  if (report === "product") return <ProductReport range={range.range} rows={await salesByProduct(range.range)} />;
  if (report === "sport") return <SportReport range={range.range} rows={await salesBySport(range.range)} />;
  return <PeriodReport report={await salesByPeriod(range.range)} />;
}

function PeriodReport({ report }: { report: PeriodReportData }) {
  const { range } = report;
  return (
    <section aria-labelledby="period-title" className="space-y-6">
      <h2 id="period-title" className="text-xl font-bold">
        Sales from {rangeText(range)}
      </h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Orders" value={String(report.orders)} />
        <Stat label="Items sold" value={String(report.quantity)} />
        <Stat label="Total sales" value={formatPrice(report.sales)} />
      </div>
      {report.days.length === 0 ? (
        noSales(range)
      ) : (
        <div className={tableClass}>
          <table className="w-full min-w-[32rem] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-mute">
                <th scope="col" className="px-5 py-3 font-medium">
                  Day
                </th>
                <th scope="col" className={cx(th, "text-right")}>
                  Orders
                </th>
                <th scope="col" className={cx(th, "text-right")}>
                  Items sold
                </th>
                <th scope="col" className="px-5 py-3 text-right font-medium">
                  Sales
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {report.days.map((row) => (
                <tr key={row.day}>
                  <td className="px-5 py-3 font-semibold">{showDay(row.day)}</td>
                  <td className="px-3 py-3 text-right font-mono">{row.orders}</td>
                  <td className="px-3 py-3 text-right font-mono">{row.quantity}</td>
                  <td className="px-5 py-3 text-right font-mono">{formatPrice(row.sales)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ProductReport({ range, rows }: { range: DateRange; rows: ProductSalesRow[] }) {
  if (rows.length === 0) return noSales(range);
  return (
    <section aria-labelledby="product-title" className="space-y-4">
      <h2 id="product-title" className="text-xl font-bold">
        Sales by product from {rangeText(range)}
      </h2>
      <div className={tableClass}>
        <table className="w-full min-w-[36rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-mute">
              <th scope="col" className="px-5 py-3 font-medium">
                Product
              </th>
              <th scope="col" className={th}>
                Sport
              </th>
              <th scope="col" className={cx(th, "text-right")}>
                Quantity sold
              </th>
              <th scope="col" className="px-5 py-3 text-right font-medium">
                Sales value
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.productId}>
                <td className="px-5 py-3 font-semibold">
                  {row.name}
                  {!row.isActive && <span className="ml-2 text-xs font-normal text-mute">(inactive)</span>}
                </td>
                <td className="px-3 py-3">{row.sport}</td>
                <td className="px-3 py-3 text-right font-mono">{row.quantity}</td>
                <td className="px-5 py-3 text-right font-mono">{formatPrice(row.sales)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SportReport({ range, rows }: { range: DateRange; rows: SportSalesRow[] }) {
  if (rows.length === 0) return noSales(range);
  return (
    <section aria-labelledby="sport-title" className="space-y-4">
      <h2 id="sport-title" className="text-xl font-bold">
        Sales by sport from {rangeText(range)}
      </h2>
      <div className={tableClass}>
        <table className="w-full min-w-[28rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-mute">
              <th scope="col" className="px-5 py-3 font-medium">
                Sport
              </th>
              <th scope="col" className={cx(th, "text-right")}>
                Quantity sold
              </th>
              <th scope="col" className="px-5 py-3 text-right font-medium">
                Sales value
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.sportId}>
                <td className="px-5 py-3 font-semibold">
                  {row.name}
                  {!row.isActive && <span className="ml-2 text-xs font-normal text-mute">(inactive)</span>}
                </td>
                <td className="px-3 py-3 text-right font-mono">{row.quantity}</td>
                <td className="px-5 py-3 text-right font-mono">{formatPrice(row.sales)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function LowStock({ rows }: { rows: LowStockRow[] }) {
  if (rows.length === 0) {
    return (
      <Empty title="No sizes are low on stock.">
        Every active size and colour is either above its product&apos;s low-stock threshold or out of stock.
        Out-of-stock sizes are listed on the Stock page.
      </Empty>
    );
  }
  return (
    <section aria-labelledby="low-title" className="space-y-4">
      <h2 id="low-title" className="text-xl font-bold">
        Low stock: {rows.length} size{rows.length === 1 ? "" : "s"}
      </h2>
      <p className="text-sm text-mute">
        Active sizes and colours with at least one unit left and no more than their product&apos;s threshold. Lowest
        stock first.
      </p>
      <div className={tableClass}>
        <table className="w-full min-w-[44rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-mute">
              <th scope="col" className="px-5 py-3 font-medium">
                Product
              </th>
              <th scope="col" className={th}>
                SKU
              </th>
              <th scope="col" className={th}>
                Size
              </th>
              <th scope="col" className={th}>
                Colour
              </th>
              <th scope="col" className={cx(th, "text-right")}>
                Quantity
              </th>
              <th scope="col" className="px-5 py-3 text-right font-medium">
                Threshold
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.variantId}>
                <td className="px-5 py-3 font-semibold">
                  {row.productName}
                  {!row.productActive && <span className="ml-2 text-xs font-normal text-mute">(inactive product)</span>}
                </td>
                <td className="px-3 py-3 font-mono text-xs">{row.sku}</td>
                <td className="px-3 py-3">{row.size}</td>
                <td className="px-3 py-3">{row.color}</td>
                <td className="px-3 py-3 text-right">
                  <Pill tone="low">{row.quantity}</Pill>
                </td>
                <td className="px-5 py-3 text-right font-mono">{row.threshold}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
