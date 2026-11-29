import { ChevronLeft, MapPin, Pencil, Star, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice } from "@/components/ui/notice";
import { cx } from "@/lib/cx";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { listAddresses, MAX_ADDRESSES } from "@/server/modules/accounts/profile";
import { addressListAction } from "../actions";
import { AddressForm } from "./address-form";

export const metadata: Metadata = { title: "My addresses" };

const savedMessage: Record<string, string> = {
  added: "Address added.",
  edited: "Address updated.",
  deleted: "Address deleted.",
  default: "Default address changed. It will be selected first at checkout.",
};

/** Saved delivery addresses: add, edit, delete and pick the default (FR-CUS-08). */
export default async function AddressesPage({ searchParams }: PageProps<"/account/addresses">) {
  const viewer = await requirePermission(Permission.ManageOwnAccount);
  if (viewer.roleCode !== "CUSTOMER") redirect("/account");

  const [addresses, { edit, saved, error }] = await Promise.all([listAddresses(viewer.accountId), searchParams]);
  const editing = addresses.find((a) => String(a.addressId) === edit) ?? null;
  const full = addresses.length >= MAX_ADDRESSES;

  return (
    <div className="space-y-8">
      <Link href="/account" className="inline-flex items-center gap-1 text-sm font-medium text-mute hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden="true" /> My account
      </Link>

      <header>
        <p className="eyebrow text-mute">My account</p>
        <h1 className="display mt-3 text-5xl">My addresses</h1>
        <p className="mt-3 text-mute">Saved addresses appear at checkout. The default one is selected first.</p>
      </header>

      {typeof saved === "string" && savedMessage[saved] && <Notice tone="success">{savedMessage[saved]}</Notice>}
      {typeof error === "string" && <Notice tone="error">{error}</Notice>}

      {addresses.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line px-6 py-10 text-center">
          <MapPin className="mx-auto size-8 text-fog" aria-hidden="true" />
          <p className="mt-3 font-semibold" role="status">
            No saved addresses yet.
          </p>
          <p className="mt-1 text-sm text-mute">Add one below, or tick “Save this address” at checkout.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {addresses.map((a) => (
            <li
              key={a.addressId}
              className={cx(
                "rounded-2xl border bg-chalk p-5",
                a.addressId === editing?.addressId ? "border-ink ring-1 ring-ink" : "border-line",
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 text-sm leading-relaxed">
                  <p className="flex flex-wrap items-center gap-2 text-base font-semibold">
                    {a.street}
                    {a.isDefault && (
                      <span className="rounded-full bg-lime px-2 py-0.5 text-xs font-semibold">Default</span>
                    )}
                  </p>
                  <p>{a.city}</p>
                  {a.phone && <p className="text-mute">{a.phone}</p>}
                  {a.notes && <p className="text-mute">“{a.notes}”</p>}
                </div>
                <form action={addressListAction} className="flex flex-wrap items-center gap-1">
                  <input type="hidden" name="addressId" value={a.addressId} />
                  <Link
                    href={`/account/addresses?edit=${a.addressId}#address-form`}
                    className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium hover:bg-paper"
                  >
                    <Pencil className="size-4" aria-hidden="true" /> Edit
                  </Link>
                  {!a.isDefault && (
                    <button
                      name="intent"
                      value="default"
                      className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium hover:bg-paper"
                    >
                      <Star className="size-4" aria-hidden="true" /> Make default
                    </button>
                  )}
                  <button
                    name="intent"
                    value="delete"
                    className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-mute hover:bg-danger-soft hover:text-danger"
                    aria-label={`Delete ${a.street}, ${a.city}`}
                  >
                    <Trash2 className="size-4" aria-hidden="true" /> Delete
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      <section
        id="address-form"
        aria-labelledby="address-form-title"
        className="scroll-mt-24 rounded-3xl border border-line bg-chalk p-6 sm:p-8"
      >
        <h2 id="address-form-title" className="mb-6 text-xl font-bold">
          {editing ? "Edit address" : "Add an address"}
        </h2>
        {full && !editing ? (
          <p className="text-sm text-mute">
            You have {MAX_ADDRESSES} saved addresses, the most allowed. Delete one to add another.
          </p>
        ) : (
          <AddressForm key={editing?.addressId ?? "new"} editing={editing} first={addresses.length === 0} />
        )}
      </section>
    </div>
  );
}
