import { EyeOff, Pencil, Power } from "lucide-react";
import Link from "next/link";
import { Notice } from "@/components/ui/notice";
import { cx } from "@/lib/cx";
import { requirePermission } from "@/server/auth/current";
import { Permission } from "@/server/auth/permissions";
import { type GroupKind, groupLabels, listGroups } from "@/server/modules/catalog/manage";
import { groupStatusAction } from "./actions";
import { GroupForm } from "./group-form";
import { Pill, SectionTabs } from "./section-tabs";

const savedMessage = (one: string): Record<string, string> => ({
  created: `The ${one} was added.`,
  renamed: "The new name is saved.",
  activated: `The ${one} is active and back in the store.`,
  deactivated: `The ${one} is inactive. Its products are hidden from customers until it is active again.`,
});

const intro: Record<GroupKind, string> = {
  category:
    "Product types such as footwear or equipment. An inactive category leaves the store's filters, and its products are hidden from customers.",
  sport:
    "The sports of Shop by Sport and the Gear Finder. An inactive sport leaves Shop by Sport, and its products are hidden from customers.",
};

type Props = { kind: GroupKind; searchParams: Record<string, string | string[] | undefined> };

/** Manager Workflow 1 for categories (FR-MGR-24) and sports (FR-MGR-25): create, rename, deactivate. */
export async function GroupPage({ kind, searchParams }: Props) {
  await requirePermission(Permission.ManageCatalog);

  const rows = await listGroups(kind);
  const { one, many } = groupLabels[kind];
  const label = one.charAt(0).toUpperCase() + one.slice(1);
  const path = kind === "category" ? "/office/products/categories" : "/office/products/sports";

  const edit = typeof searchParams.edit === "string" ? Number(searchParams.edit) : null;
  const editing = rows.find((row) => row.id === edit) ?? null;
  const saved = typeof searchParams.saved === "string" ? savedMessage(one)[searchParams.saved] : undefined;
  const error = typeof searchParams.error === "string" ? searchParams.error : undefined;

  return (
    <div className="max-w-4xl space-y-8">
      <header className="animate-rise">
        <p className="eyebrow text-mute">Catalogue</p>
        <h1 className="display mt-3 text-5xl sm:text-6xl">{many.charAt(0).toUpperCase() + many.slice(1)}</h1>
        <p className="mt-3 max-w-xl text-mute">{intro[kind]}</p>
      </header>

      <SectionTabs active={kind === "category" ? "categories" : "sports"} />

      {saved && <Notice tone="success">{saved}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      {rows.length === 0 ? (
        <p
          className="rounded-3xl border border-dashed border-line px-6 py-10 text-center text-sm text-mute"
          role="status"
        >
          No {many} yet. Add the first one below.
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-3xl border border-line bg-chalk">
          {rows.map((row) => (
            <li
              key={row.id}
              className={cx(
                "flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-3.5",
                row.id === editing?.id && "bg-lime-soft",
              )}
            >
              <span className={cx("flex-1 font-semibold", !row.isActive && "text-mute")}>{row.name}</span>
              <span className="text-xs text-mute">
                {row.products} product{row.products === 1 ? "" : "s"}
              </span>
              {row.isActive ? <Pill tone="ok">Active</Pill> : <Pill tone="off">Inactive</Pill>}
              <form action={groupStatusAction} className="flex gap-1 text-sm">
                <input type="hidden" name="kind" value={kind} />
                <input type="hidden" name="id" value={row.id} />
                <Link
                  href={`${path}?edit=${row.id}#group-form`}
                  className="flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium hover:bg-paper"
                  aria-label={`Rename ${row.name}`}
                >
                  <Pencil className="size-3.5" aria-hidden="true" /> Rename
                </Link>
                <button
                  name="intent"
                  value={row.isActive ? "deactivate" : "activate"}
                  className="flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium text-mute hover:bg-paper hover:text-ink"
                  aria-label={`${row.isActive ? "Deactivate" : "Activate"} ${row.name}`}
                >
                  {row.isActive ? (
                    <EyeOff className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Power className="size-3.5" aria-hidden="true" />
                  )}
                  {row.isActive ? "Deactivate" : "Activate"}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}

      <section
        id="group-form"
        aria-labelledby="group-form-title"
        className="scroll-mt-24 rounded-3xl border border-line bg-chalk p-6 sm:p-8"
      >
        <h2 id="group-form-title" className="mb-5 text-xl font-bold">
          {editing ? `Rename ${editing.name}` : `Add a ${one}`}
        </h2>
        <GroupForm
          key={editing?.id ?? "new"}
          kind={kind}
          label={label}
          editing={editing && { id: editing.id, name: editing.name }}
          cancelHref={path}
        />
      </section>
    </div>
  );
}
