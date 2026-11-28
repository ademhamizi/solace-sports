import { and, count, desc, eq, gte, ilike, inArray, lt, or, type SQL, sql } from "drizzle-orm";
import { db } from "@/server/db";
import { account, auditLog } from "@/server/db/schema";
import { type AuditEvent, type AuditKind, auditEvents, eventsOfKind } from "./events";

export const PAGE_SIZE = 40;

export type AuditFilters = {
  kind?: AuditKind;
  search?: string;
  from?: string; // YYYY-MM-DD, Beirut time
  to?: string;
  page?: number;
};

const beirutDay = (day: string) => sql`(${day}::date)::timestamp at time zone 'Asia/Beirut'`;

function conditions({ search, from, to }: AuditFilters): SQL[] {
  const where: SQL[] = [];
  if (from) where.push(gte(auditLog.createdAt, beirutDay(from)));
  if (to) where.push(lt(auditLog.createdAt, sql`${beirutDay(to)} + interval '1 day'`));
  if (search) {
    const term = `%${search.replace(/[%_\\]/g, "\\$&")}%`;
    where.push(
      or(
        ilike(account.fullName, term),
        ilike(account.email, term),
        ilike(auditLog.details, term),
        ilike(auditLog.entityId, term),
        ilike(auditLog.ipAddress, term),
      )!,
    );
  }
  return where;
}

/** Newest first, filtered and paged. Joins the account so the page can name who did what. */
export async function searchAuditLog(filters: AuditFilters) {
  const page = Math.max(1, filters.page ?? 1);
  const where = conditions(filters);
  if (filters.kind) where.push(inArray(auditLog.eventType, eventsOfKind(filters.kind)));

  const rows = await db
    .select({
      id: auditLog.logId,
      event: auditLog.eventType,
      entityType: auditLog.entityType,
      entityId: auditLog.entityId,
      details: auditLog.details,
      oldValue: auditLog.oldValue,
      newValue: auditLog.newValue,
      ip: auditLog.ipAddress,
      at: auditLog.createdAt,
      accountName: account.fullName,
      accountRole: account.roleCode,
    })
    .from(auditLog)
    .leftJoin(account, eq(account.accountId, auditLog.accountId))
    .where(and(...where))
    .orderBy(desc(auditLog.createdAt), desc(auditLog.logId))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  const [{ total }] = await db
    .select({ total: count() })
    .from(auditLog)
    .leftJoin(account, eq(account.accountId, auditLog.accountId))
    .where(and(...where));

  return {
    rows: rows.map((row) => ({ ...row, event: row.event as AuditEvent })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export type AuditRow = Awaited<ReturnType<typeof searchAuditLog>>["rows"][number];

/** How many entries of each kind match the other filters. Drives the summary tiles. */
export async function countByKind(filters: AuditFilters): Promise<Record<AuditKind, number>> {
  const rows = await db
    .select({ event: auditLog.eventType, total: count() })
    .from(auditLog)
    .leftJoin(account, eq(account.accountId, auditLog.accountId))
    .where(and(...conditions(filters)))
    .groupBy(auditLog.eventType);

  const totals: Record<AuditKind, number> = { access: 0, alert: 0, permission: 0, change: 0 };
  for (const row of rows) {
    const kind = auditEvents[row.event as AuditEvent]?.kind;
    if (kind) totals[kind] += row.total;
  }
  return totals;
}
