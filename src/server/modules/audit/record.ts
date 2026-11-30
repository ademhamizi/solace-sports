import { db, type Executor } from "@/server/db";
import { auditLog } from "@/server/db/schema";
import type { AuditEvent } from "./events";

export type AuditEntry = {
  event: AuditEvent;
  accountId?: number | null;
  entityType?: string;
  entityId?: string | number;
  details?: string;
  /** Before and after, shown in the audit log as "from → to". */
  oldValue?: Record<string, unknown>;
  newValue?: Record<string, unknown>;
  ipAddress?: string | null;
};

export async function recordAudit(entry: AuditEntry, executor: Executor = db) {
  await executor.insert(auditLog).values({
    eventType: entry.event,
    accountId: entry.accountId ?? null,
    entityType: entry.entityType,
    entityId: entry.entityId?.toString(),
    details: entry.details?.slice(0, 500),
    oldValue: entry.oldValue ?? null,
    newValue: entry.newValue ?? null,
    ipAddress: entry.ipAddress ?? null,
  });
}
