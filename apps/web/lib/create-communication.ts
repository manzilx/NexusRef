import { recordAuditEvent } from "@/lib/audit-log";
import {
  allocateNextSequence,
  appendCommunication,
  getWorkspaceSnapshot
} from "@/lib/workspace-store";
import {
  canWriteToFolder,
  generateReference,
  getFolderPermissionForUser,
  getUserById,
  referenceTypeForCommunicationKind,
  type Communication,
  type CreateCommunicationRequest
} from "@nexusref/domain";

export type CreateCommunicationOutcome =
  | { ok: true; communication: Communication }
  | { ok: false; status: number; error: string };

export async function createWorkspaceCommunication(body: CreateCommunicationRequest): Promise<CreateCommunicationOutcome> {
  const snapshot = await getWorkspaceSnapshot();
  const tenant = snapshot.tenants.find((item) => item.id === body.tenantId);
  const project = snapshot.projects.find((item) => item.id === body.projectId);
  const folder = snapshot.folders.find((item) => item.id === body.folderId);
  const user = getUserById(snapshot, body.userId);
  const permission = getFolderPermissionForUser(snapshot, body.userId, body.folderId);

  if (!tenant || !project || !folder || !user) {
    return { ok: false, status: 400, error: "Unknown tenant, project, folder, or user." };
  }

  if (folder.projectId !== body.projectId || folder.tenantId !== body.tenantId) {
    return { ok: false, status: 400, error: "Folder does not belong to the selected project." };
  }

  if (!canWriteToFolder(permission)) {
    return { ok: false, status: 403, error: "Write access to this folder is required." };
  }

  const year = new Date().getFullYear();
  const refType = referenceTypeForCommunicationKind(body.kind);
  const sequence = await allocateNextSequence(tenant.code, project.code, refType, year);
  const reference = generateReference({
    tenantCode: tenant.code,
    projectCode: project.code,
    type: refType,
    year,
    sequence,
    version: 1
  });

  const participants =
    body.participants && body.participants.length > 0
      ? body.participants.map((item) => item.trim()).filter(Boolean)
      : [user.name];

  const communication: Communication = {
    id: `comm-${crypto.randomUUID()}`,
    tenantId: body.tenantId,
    projectId: body.projectId,
    folderId: body.folderId,
    kind: body.kind,
    subject: body.subject.trim(),
    participants,
    preview: body.preview.trim(),
    reference,
    priority: body.priority ?? "Normal",
    updatedAt: new Date().toISOString()
  };

  await appendCommunication(communication);

  return { ok: true, communication };
}

export async function createWorkspaceCommunicationWithAudit(
  body: CreateCommunicationRequest,
  auditMetadata?: Record<string, unknown> | null
): Promise<CreateCommunicationOutcome> {
  const result = await createWorkspaceCommunication(body);

  if (!result.ok) {
    return result;
  }

  await recordAuditEvent({
    tenantId: body.tenantId,
    userId: body.userId,
    action: "communication.created",
    entityType: "communication",
    entityId: result.communication.id,
    metadata: {
      reference: result.communication.reference,
      subject: result.communication.subject,
      kind: body.kind,
      ...(auditMetadata ?? {})
    }
  });

  return result;
}
