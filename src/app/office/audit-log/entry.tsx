import { ArrowRight } from "lucide-react";
import { formatTime } from "@/lib/dates";
import { auditEvents, type AuditKind } from "@/server/modules/audit/events";
import type { AuditRow } from "@/server/modules/audit/search";
import { cx } from "@/lib/cx";
import { changeOf, subjectOf } from "./describe";

export const kindStyle: Record<AuditKind, string> = {
  access: "bg-fog",
  alert: "bg-danger",
  permission: "bg-ink ring-2 ring-lime",
  change: "bg-lime ring-2 ring-ink",
};

export function AuditEntry({ row }: { row: AuditRow }) {
  const { label, kind } = auditEvents[row.event] ?? { label: row.event, kind: "access" };
  const change = changeOf(row);
  const subject = subjectOf(row);

  return (
    <li className="grid grid-cols-[4.75rem_minmax(0,1fr)] gap-x-4 gap-y-2 py-4 sm:grid-cols-[5.5rem_minmax(0,1fr)_14rem]">
      <time dateTime={row.at.toISOString()} className="pt-0.5 font-mono text-xs tabular-nums text-mute">
        {formatTime(row.at)}
      </time>

      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cx("size-2 shrink-0 rounded-full", kindStyle[kind])} aria-hidden="true" />
          <span className={cx("font-semibold", kind === "alert" && "text-danger")}>{label}</span>
          {subject && <span className="truncate text-mute">{subject}</span>}
        </p>
        {change && (
          <p className="mt-2 flex flex-wrap items-center gap-2 font-mono text-xs">
            <span className="rounded-md bg-paper px-2 py-1 text-mute line-through decoration-fog">{change.from}</span>
            <ArrowRight className="size-3.5 text-fog" aria-label="changed to" />
            <span className="rounded-md bg-lime px-2 py-1 font-medium text-ink">{change.to}</span>
          </p>
        )}
      </div>

      <div className="col-start-2 text-xs sm:col-start-3 sm:text-right">
        {row.accountName ? (
          <p>
            <span className="font-medium">{row.accountName}</span>{" "}
            <span className="text-fog">· {row.accountRole?.toLowerCase()}</span>
          </p>
        ) : (
          <p className="text-mute">{kind === "change" ? "Direct database change" : "No matching account"}</p>
        )}
        {row.ip && <p className="mt-0.5 font-mono text-[0.7rem] text-fog">{row.ip}</p>}
      </div>
    </li>
  );
}
