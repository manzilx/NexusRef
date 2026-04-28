import { mkdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export const UPLOAD_ROOT = path.join(process.cwd(), "uploads");

export function sanitizeFilename(name: string): string {
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]+/g, "_");

  return base.slice(0, 180) || "file";
}

export async function writeUploadFile(
  tenantId: string,
  documentId: string,
  originalName: string,
  data: Buffer
): Promise<{ storageKey: string; sizeBytes: number }> {
  const safe = sanitizeFilename(originalName);
  const dir = path.join(UPLOAD_ROOT, tenantId, documentId);

  await mkdir(dir, { recursive: true });

  const dest = path.join(dir, safe);

  await writeFile(dest, data);

  const storageKey = path.posix.join(tenantId, documentId, safe);

  return { storageKey, sizeBytes: data.length };
}

export function resolveStoredFilePath(storageKey: string): string {
  const normalized = storageKey.replace(/\\/g, "/").split("/").filter(Boolean);

  return path.join(UPLOAD_ROOT, ...normalized);
}

export async function fileExistsSafe(storageKey: string): Promise<string | null> {
  const resolved = path.resolve(resolveStoredFilePath(storageKey));
  const root = path.resolve(UPLOAD_ROOT);

  if (!resolved.startsWith(root)) {
    return null;
  }

  try {
    await stat(resolved);

    return resolved;
  } catch {
    return null;
  }
}

export async function removeStoredFileIfExists(storageKey: string | null | undefined): Promise<void> {
  if (!storageKey) {
    return;
  }

  const absolutePath = await fileExistsSafe(storageKey);

  if (!absolutePath) {
    return;
  }

  try {
    await unlink(absolutePath);
  } catch {
    /* best-effort */
  }
}

