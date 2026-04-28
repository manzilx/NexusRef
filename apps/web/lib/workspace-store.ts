import {
  maxSequenceForReferencePrefix,
  workspaceSnapshot as seedSnapshot,
  type Communication,
  type CommunicationDraftRequest,
  type DocumentMetadataPatch,
  type DocumentRecord,
  type ReferenceInput,
  type WorkflowTask,
  type WorkspaceSnapshot
} from "@nexusref/domain";
import {
  deleteDocumentRecordById,
  insertCommunication,
  insertDocumentRecord,
  isDatabaseConfigured,
  loadFullSnapshot,
  updateDocumentFields,
  updateWorkflowTaskStatus
} from "@nexusref/db";

let memorySnapshot: WorkspaceSnapshot = structuredClone(seedSnapshot);
const lastAllocatedSequence = new Map<string, number>();

function allocationKey(tenantCode: string, projectCode: string, type: ReferenceInput["type"], year: number): string {
  return `${tenantCode}|${projectCode}|${type}|${year}`;
}

function currentYear(): number {
  return new Date().getFullYear();
}

async function resolveSnapshot(): Promise<WorkspaceSnapshot> {
  if (isDatabaseConfigured()) {
    return loadFullSnapshot();
  }

  return memorySnapshot;
}

async function nextSequenceNumber(
  tenantCode: string,
  projectCode: string,
  type: ReferenceInput["type"],
  year: number = currentYear()
): Promise<number> {
  const snapshot = await resolveSnapshot();
  const fromData = maxSequenceForReferencePrefix(snapshot, tenantCode, projectCode, type, year);
  const fromSession = lastAllocatedSequence.get(allocationKey(tenantCode, projectCode, type, year)) ?? 0;

  return Math.max(fromData, fromSession) + 1;
}

export async function getWorkspaceSnapshot(): Promise<WorkspaceSnapshot> {
  return resolveSnapshot();
}

export async function peekNextSequence(
  tenantCode: string,
  projectCode: string,
  type: ReferenceInput["type"],
  year: number = currentYear()
): Promise<number> {
  return nextSequenceNumber(tenantCode, projectCode, type, year);
}

export async function allocateNextSequence(
  tenantCode: string,
  projectCode: string,
  type: ReferenceInput["type"],
  year: number = currentYear()
): Promise<number> {
  const key = allocationKey(tenantCode, projectCode, type, year);
  const next = await nextSequenceNumber(tenantCode, projectCode, type, year);

  lastAllocatedSequence.set(key, next);

  return next;
}

export async function appendCommunication(communication: Communication): Promise<void> {
  if (isDatabaseConfigured()) {
    await insertCommunication(communication);
    return;
  }

  memorySnapshot = {
    ...memorySnapshot,
    communications: [...memorySnapshot.communications, communication]
  };
}

export async function appendDocumentRecord(document: DocumentRecord): Promise<void> {
  if (isDatabaseConfigured()) {
    await insertDocumentRecord(document);
    return;
  }

  memorySnapshot = {
    ...memorySnapshot,
    documents: [...memorySnapshot.documents, document]
  };
}

export async function removeDocumentRecord(documentId: string): Promise<void> {
  if (isDatabaseConfigured()) {
    await deleteDocumentRecordById(documentId);
    return;
  }

  memorySnapshot = {
    ...memorySnapshot,
    documents: memorySnapshot.documents.filter((document) => document.id !== documentId),
    workflowTasks: memorySnapshot.workflowTasks.filter((task) => task.documentId !== documentId)
  };
}

export async function patchDocumentRecord(documentId: string, patch: DocumentMetadataPatch): Promise<void> {
  const now = new Date().toISOString();

  if (isDatabaseConfigured()) {
    await updateDocumentFields(documentId, {
      ...patch,
      updatedAt: new Date(now)
    });
    return;
  }

  const exists = memorySnapshot.documents.some((document) => document.id === documentId);

  if (!exists) {
    throw new Error("Unknown document.");
  }

  memorySnapshot = {
    ...memorySnapshot,
    documents: memorySnapshot.documents.map((document) =>
      document.id === documentId
        ? {
            ...document,
            ...(patch.title !== undefined ? { title: patch.title } : {}),
            ...(patch.status !== undefined ? { status: patch.status } : {}),
            ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
            updatedAt: now
          }
        : document
    )
  };
}

export async function applyWorkflowTaskStatus(taskId: string, status: WorkflowTask["status"]): Promise<void> {
  if (isDatabaseConfigured()) {
    await updateWorkflowTaskStatus(taskId, status);
    return;
  }

  const exists = memorySnapshot.workflowTasks.some((task) => task.id === taskId);

  if (!exists) {
    throw new Error("Unknown workflow task.");
  }

  memorySnapshot = {
    ...memorySnapshot,
    workflowTasks: memorySnapshot.workflowTasks.map((task) => (task.id === taskId ? { ...task, status } : task))
  };
}

export function draftRequestToCommunication(
  request: CommunicationDraftRequest,
  reference: string,
  preview: string
): Communication {
  const kind: Communication["kind"] = request.kind === "Email" ? "Email" : "Letter";
  const now = new Date().toISOString();

  return {
    id: `comm-draft-${crypto.randomUUID()}`,
    tenantId: request.tenantId,
    projectId: request.projectId,
    folderId: request.folderId,
    kind,
    subject: request.subject.trim(),
    participants: request.audience
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean),
    preview,
    reference,
    priority: "Normal",
    updatedAt: now
  };
}
