import { BadgeCheck, KeyRound } from "lucide-react";
import type { Metadata } from "next";
import { formatDate, formatDay, greeting } from "@/lib/dates";
import { accessSummary } from "@/server/auth/access";
import { requireStaff } from "@/server/auth/current";

export const metadata: Metadata = { title: "Back office" };

export default async function OfficeHome() {
  const viewer = await requireStaff();
  const access = await accessSummary(viewer.accountId, viewer.roleCode);
  const grants = access.filter((line) => line.grantedBy);

  return (
    <div className="max-w-4xl space-y-10">
      <header className="animate-rise">
        <p className="eyebrow text-mute">{formatDay(new Date())}</p>
        <h1 className="display mt-3 text-5xl sm:text-6xl">
          {greeting()},
          <br />
          {viewer.fullName.split(" ")[0]}.
        </h1>
      </header>

      <section aria-labelledby="access-title" className="rounded-3xl border border-line bg-chalk">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-6 py-5">
          <div>
            <h2 id="access-title" className="text-lg font-bold">
              Your access
            </h2>
            <p className="text-sm text-mute">
              What your {viewer.roleCode.toLowerCase()} role allows
              {grants.length > 0 &&
                `, plus ${grants.length} permission${grants.length > 1 ? "s" : ""} granted by a manager`}
              .
            </p>
          </div>
          <span className="eyebrow rounded-full bg-ink px-3 py-1.5 text-lime">{access.length} permissions</span>
        </div>

        <ul className="divide-y divide-line">
          {access.map((line) => (
            <li key={line.code} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-6 py-3.5">
              {line.grantedBy ? (
                <KeyRound className="size-4 text-ink" aria-hidden="true" />
              ) : (
                <BadgeCheck className="size-4 text-fog" aria-hidden="true" />
              )}
              <span className="flex-1 text-sm">{line.description}</span>
              {line.grantedBy ? (
                <span className="rounded-full bg-lime px-2.5 py-1 text-xs font-medium text-ink">
                  Granted by {line.grantedBy} · {formatDate(line.grantedAt!)}
                </span>
              ) : (
                <span className="font-mono text-[0.7rem] text-fog">{line.code}</span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
