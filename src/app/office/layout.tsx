import { LogOut } from "lucide-react";
import Link from "next/link";
import { initials } from "@/components/account-menu";
import { Logo } from "@/components/brand/logo";
import { SessionTimeout } from "@/components/session-timeout";
import { signOutAction } from "@/server/auth/actions";
import { requireStaff } from "@/server/auth/current";
import { policy } from "@/server/auth/policy";
import { OfficeNav } from "./office-nav";

export default async function OfficeLayout({ children }: LayoutProps<"/office">) {
  const viewer = await requireStaff();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_1fr]">
      <aside className="z-30 flex flex-col gap-4 bg-ink lg:sticky lg:top-0 px-4 py-4 text-chalk lg:h-dvh lg:gap-8 lg:px-5 lg:py-7">
        <div className="flex items-center justify-between lg:block">
          <Logo tone="light" href="/office" />
          <p className="eyebrow hidden pt-2 text-fog lg:block">Back office</p>
          <form action={signOutAction} className="lg:hidden">
            <button
              aria-label="Sign out"
              className="grid size-10 place-items-center rounded-full text-fog hover:bg-chalk/10 hover:text-chalk"
            >
              <LogOut className="size-4" aria-hidden="true" />
            </button>
          </form>
        </div>

        <OfficeNav permissions={viewer.permissions} />

        <div className="mt-auto hidden rounded-2xl bg-ink-2 p-3 lg:block">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-full bg-lime text-xs font-bold text-ink">
              {initials(viewer.fullName)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{viewer.fullName}</p>
              <p className="eyebrow !text-[0.6rem] text-fog">{viewer.roleCode.toLowerCase()}</p>
            </div>
          </div>
          <div className="mt-3 flex gap-2 text-xs">
            <Link
              href="/account/security"
              className="flex-1 rounded-lg px-2 py-1.5 text-center text-fog hover:bg-chalk/5 hover:text-chalk"
            >
              Security
            </Link>
            <form action={signOutAction} className="flex-1">
              <button className="flex w-full items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-fog hover:bg-chalk/5 hover:text-chalk">
                <LogOut className="size-3.5" aria-hidden="true" /> Sign out
              </button>
            </form>
          </div>
        </div>
      </aside>

      <main className="min-w-0 px-4 py-8 sm:px-8 lg:px-12 lg:py-10">{children}</main>
      <SessionTimeout idleMinutes={viewer.idleMinutes} warnSeconds={policy.session.warnSeconds} />
    </div>
  );
}
