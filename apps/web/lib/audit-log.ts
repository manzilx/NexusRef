import type { AuditLogEntry } from "@nexusref/domain";
import { insertAuditLogRow, isDatabaseConfigured, listAuditLogsForTenant } from "@nexusref/db";

const memoryAudit: AuditLogEntry[] = [];
const MAX_MEMORY = 500;

export async function recordAuditEvent(
  partial: Omit<AuditLogEntry, "id" | "createdAt"> & { id?: string }
): Promise<void> {
  const id = partial.id ?? `audit-${crypto.randomUUID()}`;
  const createdAt = new Date().toISOString();
  const entry: AuditLogEntry = {
    id,
    tenantId: partial.tenantId,
    userId: partial.userId,
    action: partial.action,
    entityType: partial.entityType,
    entityId: partial.entityId,
    metadata: partial.metadata ?? null,
    createdAt
  };

  if (isDatabaseConfigured()) {
    await insertAuditLogRow(entry);
    return;
  }

  memoryAudit.unshift(entry);

  if (memoryAudit.length > MAX_MEMORY) {
    memoryAudit.length = MAX_MEMORY;
  }
}

export async function getAuditEntriesForTenant(tenantId: string, limit: number): Promise<AuditLogEntry[]> {
  if (isDatabaseConfigured()) {
    return listAuditLogsForTenant(tenantId, limit);
  }

  return memoryAudit.filter((item) => item.tenantId === tenantId).slice(0, limit);
}
