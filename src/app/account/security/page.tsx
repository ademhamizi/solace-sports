import type { Metadata } from "next";
import { requireViewer } from "@/server/auth/current";
import { minPasswordLength } from "@/server/auth/policy";
import { ChangePasswordForm, CloseAccountForm } from "./forms";

export const metadata: Metadata = { title: "Password & security" };

export default async function SecurityPage() {
  const viewer = await requireViewer();

  return (
    <div className="space-y-12">
      <header>
        <p className="eyebrow text-mute">Password &amp; security</p>
        <h1 className="display mt-3 text-5xl">Keep it yours</h1>
      </header>

      <section aria-labelledby="change-password" className="rounded-3xl border border-line bg-chalk p-6 sm:p-8">
        <h2 id="change-password" className="text-xl font-bold">
          Change password
        </h2>
        <p className="mt-1 text-sm text-mute">You will stay signed in here. Every other device will be signed out.</p>
        <ChangePasswordForm minLength={minPasswordLength(viewer.roleCode)} />
      </section>

      {viewer.roleCode === "CUSTOMER" && (
        <section aria-labelledby="close-account" className="rounded-3xl border border-danger/30 p-6 sm:p-8">
          <h2 id="close-account" className="text-xl font-bold">
            Close account
          </h2>
          <p className="mt-1 max-w-prose text-sm text-mute">
            We remove your name, email, phone, addresses, wishlist and saved kits, and sign you out everywhere. Orders
            stay on record without your details, as Lebanese law requires. This cannot be undone.
          </p>
          <CloseAccountForm />
        </section>
      )}
    </div>
  );
}
