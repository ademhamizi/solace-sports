import { Package, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/ui/notice";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const viewer = await requirePermission(Permission.ManageOwnAccount);
  const { welcome } = await searchParams;

  return (
    <div className="space-y-8">
      {welcome && (
        <Notice tone="success">Your account is ready. Welcome to SOLACE, {viewer.fullName.split(" ")[0]}.</Notice>
      )}

      <header>
        <p className="eyebrow text-mute">My account</p>
        <h1 className="display mt-3 text-5xl">{viewer.fullName}</h1>
        <p className="mt-3 text-mute">{viewer.email}</p>
      </header>

      <Link
        href="/orders"
        className="group flex items-center gap-4 rounded-2xl border border-line bg-chalk p-5 transition hover:border-ink"
      >
        <span className="grid size-11 place-items-center rounded-xl bg-lime">
          <Package className="size-5" aria-hidden="true" />
        </span>
        <span>
          <span className="block font-semibold">My orders</span>
          <span className="block text-sm text-mute">
            Follow your orders, see their history, or cancel one that is Pending.
          </span>
        </span>
      </Link>

      <Link
        href="/account/security"
        className="group flex items-center gap-4 rounded-2xl border border-line bg-chalk p-5 transition hover:border-ink"
      >
        <span className="grid size-11 place-items-center rounded-xl bg-lime">
          <ShieldCheck className="size-5" aria-hidden="true" />
        </span>
        <span>
          <span className="block font-semibold">Password &amp; security</span>
          <span className="block text-sm text-mute">Change your password or close your account.</span>
        </span>
      </Link>
    </div>
  );
}
