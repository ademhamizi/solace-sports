import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

const tabs = [
  { key: "products", href: "/office/products", label: "Products" },
  { key: "categories", href: "/office/products/categories", label: "Categories" },
  { key: "sports", href: "/office/products/sports", label: "Sports" },
] as const;

export type CatalogTab = (typeof tabs)[number]["key"];

/** Products, categories and sports: the three lists of the catalogue (FR-MGR-02, 24, 25). */
export function SectionTabs({ active }: { active: CatalogTab }) {
  return (
    <nav aria-label="Catalogue" className="flex gap-1 rounded-full border border-line bg-chalk p-1 text-sm font-medium">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={tab.key === active ? "page" : undefined}
          className={cx(
            "rounded-full px-4 py-2 transition",
            tab.key === active ? "bg-ink text-chalk" : "text-mute hover:bg-paper hover:text-ink",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

/** A small coloured pill for active, inactive and the three stock marks. */
export function Pill({ tone, children }: { tone: "ok" | "off" | "low" | "out"; children: ReactNode }) {
  const tones = {
    ok: "bg-ok-soft text-ok",
    off: "bg-paper text-mute",
    low: "bg-lime text-ink",
    out: "bg-danger-soft text-danger",
  };
  return (
    <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", tones[tone])}>
      {children}
    </span>
  );
}
