import { MapPin, Package, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Notice } from "@/components/ui/notice";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { getProfile, listAddresses } from "@/server/modules/accounts/profile";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "My account" };

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const viewer = await requirePermission(Permission.ManageOwnAccount);
  const { welcome } = await searchParams;
  const isCustomer = viewer.roleCode === "CUSTOMER";
  const [profile, addresses] = isCustomer
    ? await Promise.all([getProfile(viewer.accountId), listAddresses(viewer.accountId)])
    : [null, []];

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

      <div className="grid gap-3 sm:grid-cols-3">
        {isCustomer && (
          <>
            <Card href="/orders" icon={<Package className="size-5" />} title="My orders">
              Follow, review or cancel your orders.
            </Card>
            <Card href="/account/addresses" icon={<MapPin className="size-5" />} title="My addresses">
              {addresses.length === 0
                ? "Save an address for faster checkout."
                : `${addresses.length} saved ${addresses.length === 1 ? "address" : "addresses"}.`}
            </Card>
          </>
        )}
        <Card href="/account/security" icon={<ShieldCheck className="size-5" />} title="Password & security">
          Your password and account settings.
        </Card>
      </div>

      {profile && (
        <section aria-labelledby="details-title" className="rounded-3xl border border-line bg-chalk p-6 sm:p-8">
          <h2 id="details-title" className="text-xl font-bold">
            Personal details
          </h2>
          <ProfileForm profile={profile} />
        </section>
      )}
    </div>
  );
}

function Card({ href, icon, title, children }: { href: string; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="group flex flex-col gap-3 rounded-2xl border border-line bg-chalk p-5 transition hover:border-ink"
    >
      <span className="grid size-11 place-items-center rounded-xl bg-lime" aria-hidden="true">
        {icon}
      </span>
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-mute">{children}</span>
      </span>
    </Link>
  );
}
