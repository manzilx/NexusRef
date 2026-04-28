import { readFile } from "node:fs/promises";

import { getWorkspaceSnapshot } from "@/lib/workspace-store";
import { fileExistsSafe } from "@/lib/uploads";
import { resolveActingUserId } from "@/lib/session";
import { canReadFolder, getFolderPermissionForUser } from "@nexusref/domain";

export const runtime = "nodejs";

function sanitizeDownloadStem(title: string, reference: string): string {
  const raw = title.trim() || reference.trim() || "document";
  const cleaned = raw.replace(/[/\\?%*:|"<>]/g, "_").replace(/\s+/g, " ").trim().slice(0, 160);

  return cleaned || "document";
}

function extensionFromStorageKey(storageKey: string): string {
  const base = storageKey.split("/").pop() ?? "";
  const dot = base.lastIndexOf(".");

  if (dot === -1 || dot === base.length - 1) {
    return "";
  }

  const ext = base.slice(dot).toLowerCase();

  if (!/^\.[a-z0-9._+-]{1,16}$/.test(ext)) {
    return "";
  }

  return ext;
}

function extensionFromMime(mimeType: string | null | undefined): string {
  switch ((mimeType ?? "").split(";")[0]?.trim().toLowerCase()) {
    case "application/pdf":
      return ".pdf";
    case "image/png":
      return ".png";
    case "image/jpeg":
      return ".jpg";
    case "image/gif":
      return ".gif";
    case "image/webp":
      return ".webp";
    case "text/plain":
      return ".txt";
    case "text/csv":
      return ".csv";
    default:
      return "";
  }
}

function resolveDownloadFilename(document: {
  title: string;
  reference: string;
  storageKey?: string | null;
  mimeType?: string | null;
}): string {
  const stem = sanitizeDownloadStem(document.title, document.reference);
  const fromKey = extensionFromStorageKey(document.storageKey ?? "");
  const fromMime = fromKey ? "" : extensionFromMime(document.mimeType);
  const ext = fromKey || fromMime;

  if (!ext) {
    return stem;
  }

  if (stem.toLowerCase().endsWith(ext.toLowerCase())) {
    return stem;
  }

  return `${stem}${ext}`;
}

function asciiContentDispositionFallback(name: string): string {
  const normalized = name.normalize("NFKD").replace(/\p{M}/gu, "");
  const ascii = normalized.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "'").trim().slice(0, 120);

  return ascii || "download";
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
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

  if (!document || !document.storageKey) {
    return Response.json({ error: "Document or file not found." }, { status: 404 });
  }

  const permission = getFolderPermissionForUser(snapshot, userId, document.folderId);

  if (!canReadFolder(permission)) {
    return Response.json({ error: "Read access to this folder is required." }, { status: 403 });
  }

  const absPath = await fileExistsSafe(document.storageKey);

  if (!absPath) {
    return Response.json({ error: "File missing on server." }, { status: 404 });
  }

  const filename = resolveDownloadFilename(document);
  const buffer = await readFile(absPath);

  return new Response(buffer, {
    headers: {
      "Content-Type": document.mimeType ?? "application/octet-stream",
      "Content-Disposition": `attachment; filename="${asciiContentDispositionFallback(filename)}"; filename*=UTF-8''${encodeURIComponent(filename)}`
    }
  });
}
