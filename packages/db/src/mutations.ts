import type { Communication, DocumentRecord, WorkflowTask } from "@nexusref/domain";
import { prisma } from "./client";

export async function insertCommunication(communication: Communication): Promise<void> {
  await prisma.communication.create({
    data: {
      id: communication.id,
      tenantId: communication.tenantId,
      projectId: communication.projectId,
      folderId: communication.folderId,
      kind: communication.kind,
      subject: communication.subject,
      participants: communication.participants,
      preview: communication.preview,
      reference: communication.reference ?? null,
      priority: communication.priority,
      updatedAt: new Date(communication.updatedAt)
    }
  });
}

export async function updateWorkflowTaskStatus(taskId: string, status: WorkflowTask["status"]): Promise<void> {
  await prisma.workflowTask.update({
    where: { id: taskId },
    data: { status }
  });
}

export async function insertDocumentRecord(document: DocumentRecord): Promise<void> {
  await prisma.documentRecord.create({
    data: {
      id: document.id,
      tenantId: document.tenantId,
      projectId: document.projectId,
      folderId: document.folderId,
      title: document.title,
      reference: document.reference,
      type: document.type,
      version: document.version,
      status: document.status,
      tags: document.tags,
      updatedAt: new Date(document.updatedAt),
      storageKey: document.storageKey ?? null,
      mimeType: document.mimeType ?? null,
      sizeBytes: document.sizeBytes ?? null
    }
  });
}

export async function deleteDocumentRecordById(documentId: string): Promise<void> {
  await prisma.$transaction([
    prisma.workflowTask.deleteMany({ where: { documentId } }),
    prisma.documentRecord.delete({ where: { id: documentId } })
  ]);
}

export async function updateDocumentFields(
  documentId: string,
  data: {
    title?: string;
    status?: DocumentRecord["status"];
    tags?: string[];
    updatedAt: Date;
  }
): Promise<void> {
  await prisma.documentRecord.update({
    where: { id: documentId },
    data: {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.tags !== undefined ? { tags: data.tags } : {}),
      updatedAt: data.updatedAt
    }
  });
}
