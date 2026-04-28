import { recordAuditEvent } from "@/lib/audit-log";
import { resolveActingUserId } from "@/lib/session";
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
  isCreateCommunicationRequest,
  referenceTypeForCommunicationKind,
  type Communication
} from "@nexusref/domain";

export async function POST(request: Request) {
  const raw: unknown = await request.json().catch(() => null);

  if (!raw || typeof raw !== "object") {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const partial = raw as Record<string, unknown>;
  const explicitUserId = typeof partial.userId === "string" ? partial.userId : "";
  const resolvedUserId = await resolveActingUserId(request, explicitUserId);
  const body = { ...partial, userId: resolvedUserId } as unknown;

  if (!isCreateCommunicationRequest(body)) {
    return Response.json(
      {
        error:
          "Body must include tenantId, projectId, folderId, userId, kind (Email | Letter | Chat | Meeting), subject (min 2 chars), and preview (min 1 char)."
      },
      { status: 400 }
    );
  }

  const snapshot = await getWorkspaceSnapshot();
  const tenant = snapshot.tenants.find((item) => item.id === body.tenantId);
  const project = snapshot.projects.find((item) => item.id === body.projectId);
  const folder = snapshot.folders.find((item) => item.id === body.folderId);
  const user = getUserById(snapshot, body.userId);
  const permission = getFolderPermissionForUser(snapshot, body.userId, body.folderId);

  if (!tenant || !project || !folder || !user) {
    return Response.json({ error: "Unknown tenant, project, folder, or user." }, { status: 400 });
  }

  if (folder.projectId !== body.projectId || folder.tenantId !== body.tenantId) {
    return Response.json({ error: "Folder does not belong to the selected project." }, { status: 400 });
  }

  if (!canWriteToFolder(permission)) {
    return Response.json({ error: "Write access to this folder is required." }, { status: 403 });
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

  await recordAuditEvent({
    tenantId: body.tenantId,
    userId: body.userId,
    action: "communication.created",
    entityType: "communication",
    entityId: communication.id,
    metadata: { reference, subject: communication.subject, kind: body.kind }
  });

  return Response.json({ communication });
}
