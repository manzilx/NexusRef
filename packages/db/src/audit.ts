import type { Prisma } from "@prisma/client";
import type { AuditLogEntry } from "@nexusref/domain";
import { prisma } from "./client";

export async function insertAuditLogRow(entry: AuditLogEntry): Promise<void> {
  const metadata =
    entry.metadata === null || entry.metadata === undefined
      ? undefined
      : (entry.metadata as Prisma.InputJsonValue);

  await prisma.auditLog.create({
    data: {
      id: entry.id,
      tenantId: entry.tenantId,
      userId: entry.userId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      metadata,
      createdAt: new Date(entry.createdAt)
    }
  });
}

export async function listAuditLogsForTenant(tenantId: string, limit: number): Promise<AuditLogEntry[]> {
  const rows = await prisma.auditLog.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
    take: limit
  });

  return rows.map((row) => ({
    id: row.id,
    tenantId: row.tenantId,
    userId: row.userId,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    metadata:
      row.metadata === null || row.metadata === undefined ? null : (row.metadata as Record<string, unknown>),
    createdAt: row.createdAt.toISOString()
  }));
}
