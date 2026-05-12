import { recordAuditEvent } from "@/lib/audit-log";
import { suggestTagsForUpload } from "@/lib/ai-runtime";
import { resolveActingUserId } from "@/lib/session";
import {
  allocateNextSequence,
  appendDocumentRecord,
  getWorkspaceSnapshot
} from "@/lib/workspace-store";
import { writeUploadFile } from "@/lib/uploads";
import {
  canWriteToFolder,
  generateReference,
  getFolderPermissionForUser,
  getUserById,
  type DocumentRecord
} from "@nexusref/domain";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const formData = await request.formData().catch(() => null);

  if (!formData) {
    return Response.json({ error: "Expected multipart form data." }, { status: 400 });
  }

  const tenantId = String(formData.get("tenantId") ?? "");
  const projectId = String(formData.get("projectId") ?? "");
  const folderId = String(formData.get("folderId") ?? "");
  const formUserId = String(formData.get("userId") ?? "").trim();
  const userId = formUserId || (await resolveActingUserId(request));
  const titleRaw = String(formData.get("title") ?? "").trim();
  const tagsRaw = String(formData.get("tags") ?? "").trim();
  const aiSuggestTags = String(formData.get("aiSuggestTags") ?? "").toLowerCase() === "true";
  const file = formData.get("file");

  if (!tenantId || !projectId || !folderId || !userId) {
    return Response.json({ error: "tenantId, projectId, folderId, and userId are required." }, { status: 400 });
  }

  if (!(file instanceof File) || file.size === 0) {
    return Response.json({ error: "A non-empty file is required." }, { status: 400 });
  }

  const snapshot = await getWorkspaceSnapshot();
  const tenant = snapshot.tenants.find((item) => item.id === tenantId);
  const project = snapshot.projects.find((item) => item.id === projectId);
  const folder = snapshot.folders.find((item) => item.id === folderId);
  const user = getUserById(snapshot, userId);
  const permission = getFolderPermissionForUser(snapshot, userId, folderId);

  if (!tenant || !project || !folder || !user) {
    return Response.json({ error: "Unknown tenant, project, folder, or user." }, { status: 400 });
  }

  if (folder.projectId !== projectId || folder.tenantId !== tenantId) {
    return Response.json({ error: "Folder does not belong to the selected project." }, { status: 400 });
  }

  if (!canWriteToFolder(permission)) {
    return Response.json({ error: "Write access to this folder is required." }, { status: 403 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const documentId = `doc-upload-${crypto.randomUUID()}`;
  const { storageKey, sizeBytes } = await writeUploadFile(tenantId, documentId, file.name, buffer);

  const year = new Date().getFullYear();
  const sequence = await allocateNextSequence(tenant.code, project.code, "MEM", year);
  const reference = generateReference({
    tenantCode: tenant.code,
    projectCode: project.code,
    type: "MEM",
    year,
    sequence,
    version: 1
  });

  const title = titleRaw || file.name || "Uploaded document";

  let tags: string[];

  if (tagsRaw) {
    tags = tagsRaw
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);
  } else if (aiSuggestTags) {
    const suggested = await suggestTagsForUpload({ title, fileName: file.name });
    tags = suggested.tags.length ? suggested.tags : ["upload"];
  } else {
    tags = ["upload"];
  }

  const now = new Date().toISOString();

  const document: DocumentRecord = {
    id: documentId,
    tenantId,
    projectId,
    folderId,
    title,
    reference,
    type: "Memo",
    version: 1,
    status: "Draft",
    tags,
    updatedAt: now,
    storageKey,
    mimeType: file.type || "application/octet-stream",
    sizeBytes
  };

  try {
    await appendDocumentRecord(document);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Unable to save document metadata." },
      { status: 500 }
    );
  }

  await recordAuditEvent({
    tenantId,
    userId,
    action: "document.uploaded",
    entityType: "document",
    entityId: document.id,
    metadata: {
      title: document.title,
      reference: document.reference,
      sizeBytes: document.sizeBytes,
      ...(aiSuggestTags ? { aiSuggestedTags: true } : {})
    }
  });

  return Response.json({ document });
}
