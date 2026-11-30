import { Layers, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatPrice } from "@/lib/money";
import { getViewer, requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { DEFAULT_KIT_NAME, KIT_NAME_MAX, listKits } from "@/server/modules/kits/kits";
import { createKitAction } from "./actions";

export const metadata: Metadata = { title: "Build your sports kit" };

/** Build Your Sports Kit: the customer's saved kits and a new one (FR-CUS-42, FR-CUS-57). */
export default async function KitsPage({ searchParams }: PageProps<"/kits">) {
  if (!(await getViewer())) redirect("/login?next=/kits");
  const viewer = await requirePermission(Permission.PlaceOrders);
  const [kits, { notice, error }] = await Promise.all([listKits(viewer.accountId), searchParams]);

  return (
    <div className="space-y-8">
      <header>
        <p className="eyebrow text-mute">Build your sports kit</p>
        <h1 className="display mt-3 text-5xl">Kits</h1>
        <p className="mt-3 max-w-xl text-mute">
          Put together the gear you need, see the total, and add the whole kit to your cart at once.
        </p>
      </header>

      {typeof error === "string" && <Notice tone="error">{error}</Notice>}
      {typeof notice === "string" && <Notice tone="success">{notice}</Notice>}

      <form
        action={createKitAction}
        className="flex flex-col gap-3 rounded-3xl border border-line bg-chalk p-5 sm:flex-row sm:items-end"
      >
        <label className="flex-1 space-y-2">
          <span className="block text-sm font-semibold">Name your new kit</span>
          <input
            name="name"
            defaultValue={DEFAULT_KIT_NAME}
            maxLength={KIT_NAME_MAX}
            required
            className="block h-12 w-full rounded-xl border border-line bg-chalk px-4"
          />
        </label>
        <SubmitButton variant="ink" pendingLabel="Creating…">
          <Plus className="size-4" aria-hidden="true" /> New kit
        </SubmitButton>
      </form>

      {kits.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line px-6 py-16 text-center">
          <Layers className="mx-auto size-10 text-fog" aria-hidden="true" />
          <p className="mt-4 text-lg font-semibold" role="status">
            You have no saved kits yet.
          </p>
          <p className="mt-2 text-sm text-mute">Create one above and start adding products.</p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {kits.map((k) => (
            <li key={k.kitId}>
              <Link
                href={`/kits/${k.kitId}`}
                className="block rounded-3xl border border-line bg-chalk p-5 transition hover:border-ink"
              >
                <p className="text-lg font-semibold">{k.name}</p>
                <p className="mt-1 text-sm text-mute">
                  {k.items} {k.items === 1 ? "item" : "items"} ·{" "}
                  <span className="font-mono tabular-nums">{formatPrice(k.total)}</span>
                </p>
                <p className="mt-3 text-sm font-semibold underline">Open kit</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
