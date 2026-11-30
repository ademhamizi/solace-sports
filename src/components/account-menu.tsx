import { ChevronDown, LogOut } from "lucide-react";
import Link from "next/link";
import { signOutAction } from "@/server/auth/actions";
import type { Viewer } from "@/server/auth/current";
import { isStaff } from "@/server/auth/policy";

const roleLabel = { CUSTOMER: "Customer", EMPLOYEE: "Employee", MANAGER: "Manager" };

export const initials = (name: string) =>
  name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export function AccountMenu({ viewer }: { viewer: Viewer }) {
  const links = isStaff(viewer.roleCode)
    ? [
        { href: "/office", label: "Back office" },
        { href: "/account/security", label: "Password & security" },
      ]
    : [
        { href: "/account", label: "My account" },
        { href: "/orders", label: "My orders" },
        { href: "/wishlist", label: "Wishlist" },
        { href: "/kits", label: "My kits" },
        { href: "/account/security", label: "Password & security" },
      ];

  return (
    <details className="group relative">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full border border-line bg-chalk py-1 pr-3 pl-1 text-sm font-medium transition hover:border-ink [&::-webkit-details-marker]:hidden">
        <span className="grid size-8 place-items-center rounded-full bg-lime text-xs font-bold text-ink">
          {initials(viewer.fullName)}
        </span>
        <span className="hidden sm:inline">{viewer.fullName.split(" ")[0]}</span>
        <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="absolute right-0 z-40 mt-2 w-64 rounded-2xl border border-line bg-chalk p-2 shadow-xl">
        <div className="px-3 py-2">
          <p className="truncate font-semibold">{viewer.fullName}</p>
          <p className="truncate text-xs text-mute">{viewer.email}</p>
          <p className="eyebrow mt-2 text-mute">{roleLabel[viewer.roleCode]}</p>
        </div>
        <hr className="my-1 border-line" />
        {links.map((link) => (
          <Link key={link.href} href={link.href} className="block rounded-lg px-3 py-2 text-sm hover:bg-paper">
            {link.label}
          </Link>
        ))}
        <form action={signOutAction}>
          <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-danger hover:bg-danger-soft">
            <LogOut className="size-4" aria-hidden="true" /> Sign out
          </button>
        </form>
      </div>
    </details>
  );
}
