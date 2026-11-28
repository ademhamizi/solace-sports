import { db, type Executor } from "@/server/db";
import { auditLog } from "@/server/db/schema";
import type { AuditEvent } from "./events";

export type AuditEntry = {
  event: AuditEvent;
  accountId?: number | null;
  entityType?: string;
  entityId?: string | number;
  details?: string;
  ipAddress?: string | null;
};

export async function recordAudit(entry: AuditEntry, executor: Executor = db) {
  await executor.insert(auditLog).values({
    eventType: entry.event,
    accountId: entry.accountId ?? null,
    entityType: entry.entityType,
    entityId: entry.entityId?.toString(),
    details: entry.details?.slice(0, 500),
    ipAddress: entry.ipAddress ?? null,
  });
}
