"use client";

import {
  Boxes,
  ChartNoAxesCombined,
  Compass,
  LayoutGrid,
  type LucideIcon,
  Package,
  ScrollText,
  Tag,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { PermissionCode } from "@/server/auth/permissions";
import { cx } from "@/lib/cx";

type NavItem = { href: string; label: string; icon: LucideIcon; permission?: PermissionCode };

/** Back-office sections. Each one only shows for accounts holding its permission (IF-1). */
const sections: NavItem[] = [
  { href: "/office", label: "Overview", icon: LayoutGrid },
  { href: "/office/orders", label: "Orders", icon: Package, permission: "VIEW_ORDERS" },
  { href: "/office/stock", label: "Stock", icon: Boxes, permission: "VIEW_STOCK" },
  { href: "/office/products", label: "Products", icon: Tag, permission: "MANAGE_CATALOG" },
  { href: "/office/employees", label: "Employees", icon: Users, permission: "MANAGE_EMPLOYEES" },
  { href: "/office/gear-finder", label: "Gear Finder", icon: Compass, permission: "MANAGE_GEAR_RULES" },
  { href: "/office/reports", label: "Sales reports", icon: ChartNoAxesCombined, permission: "VIEW_SALES_REPORTS" },
  { href: "/office/audit-log", label: "Audit log", icon: ScrollText, permission: "VIEW_AUDIT_LOG" },
];

export function OfficeNav({ permissions }: { permissions: PermissionCode[] }) {
  const pathname = usePathname();
  const visible = sections.filter((item) => !item.permission || permissions.includes(item.permission));

  return (
    <nav aria-label="Back office" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
      {visible.map(({ href, label, icon: Icon }) => {
        const active = href === "/office" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "relative flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
              active ? "bg-chalk/[0.07] text-chalk" : "text-fog hover:bg-chalk/[0.04] hover:text-chalk",
            )}
          >
            {active && (
              <span className="absolute inset-y-2 left-0 hidden w-1 rounded-full bg-lime lg:block" aria-hidden="true" />
            )}
            <Icon className={cx("size-4", active && "text-lime")} aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
