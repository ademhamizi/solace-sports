import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/ui/notice";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { activeGroups } from "@/server/modules/catalog/manage";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Add product" };

/** Manager Workflow 1, add: name, category, sport and price are required (FR-MGR-02). */
export default async function NewProductPage() {
  await requirePermission(Permission.ManageCatalog);
  const { categories, sports } = await activeGroups();
  const ready = categories.length > 0 && sports.length > 0;

  return (
    <div className="max-w-3xl space-y-8">
      <Link
        href="/office/products"
        className="inline-flex items-center gap-1 text-sm font-medium text-mute hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden="true" /> Products
      </Link>

      <header className="animate-rise">
        <p className="eyebrow text-mute">Catalogue</p>
        <h1 className="display mt-3 text-5xl">Add product</h1>
        <p className="mt-3 text-mute">
          Save the product first. Its sizes and colours, each with an SKU and a quantity, are added on the next page.
        </p>
      </header>

      {ready ? (
        <section className="rounded-3xl border border-line bg-chalk p-6 sm:p-8">
          <ProductForm categories={categories} sports={sports} />
        </section>
      ) : (
        <Notice tone="info">
          A product needs an active category and an active sport. Add them under{" "}
          <Link href="/office/products/categories" className="font-semibold underline underline-offset-4">
            Categories
          </Link>{" "}
          and{" "}
          <Link href="/office/products/sports" className="font-semibold underline underline-offset-4">
            Sports
          </Link>{" "}
          first.
        </Notice>
      )}
    </div>
  );
}
