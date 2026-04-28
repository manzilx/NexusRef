import { recordAuditEvent } from "@/lib/audit-log";
import { removeStoredFileIfExists } from "@/lib/uploads";
import { getWorkspaceSnapshot, patchDocumentRecord, removeDocumentRecord } from "@/lib/workspace-store";
import { resolveActingUserId } from "@/lib/session";
import {
  canWriteToFolder,
  getFolderPermissionForUser,
  parseDocumentMetadataPatch
} from "@nexusref/domain";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const raw: unknown = await request.json().catch(() => null);

  if (!raw || typeof raw !== "object") {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const partial = raw as Record<string, unknown>;
  const explicitUserId = typeof partial.userId === "string" ? partial.userId : "";
  const userId = await resolveActingUserId(request, explicitUserId);

  if (!userId) {
    return Response.json(
      { error: "Acting user is required (session cookie or userId in body)." },
      { status: 400 }
    );
  }

  const patch = parseDocumentMetadataPatch(partial);

  if (!patch) {
    return Response.json(
      { error: "Provide at least one of: title (non-empty), status, or tags (string array)." },
      { status: 400 }
    );
  }

  const snapshot = await getWorkspaceSnapshot();
  const document = snapshot.documents.find((item) => item.id === id);

  if (!document) {
    return Response.json({ error: "Document not found." }, { status: 404 });
  }

  const permission = getFolderPermissionForUser(snapshot, userId, document.folderId);

  if (!canWriteToFolder(permission)) {
    return Response.json({ error: "Write access to this folder is required to edit a document." }, { status: 403 });
  }

  try {
    await patchDocumentRecord(id, patch);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Unable to update document." },
      { status: 500 }
    );
  }

  const updated = {
    ...document,
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
    updatedAt: new Date().toISOString()
  };

  await recordAuditEvent({
    tenantId: document.tenantId,
    userId,
    action: "document.updated",
    entityType: "document",
    entityId: id,
    metadata: {
      reference: document.reference,
      patch,
      previous: { title: document.title, status: document.status, tags: document.tags }
    }
  });

  return Response.json({ document: updated });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const url = new URL(request.url);
  const userId = await resolveActingUserId(request, url.searchParams.get("userId"));

  if (!userId) {
    return Response.json(
      { error: "Acting user is required (session cookie or userId query parameter)." },
      { status: 400 }
    );
  }

  const snapshot = await getWorkspaceSnapshot();
  const document = snapshot.documents.find((item) => item.id === id);

  if (!document) {
    return Response.json({ error: "Document not found." }, { status: 404 });
  }

  const permission = getFolderPermissionForUser(snapshot, userId, document.folderId);

  if (!canWriteToFolder(permission)) {
    return Response.json({ error: "Write access to this folder is required to remove a document." }, { status: 403 });
  }

  await removeStoredFileIfExists(document.storageKey);

  try {
    await removeDocumentRecord(id);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Unable to delete document." },
      { status: 500 }
    );
  }

  await recordAuditEvent({
    tenantId: document.tenantId,
    userId,
    action: "document.deleted",
    entityType: "document",
    entityId: id,
    metadata: { reference: document.reference, title: document.title }
  });

  return Response.json({ ok: true });
}
