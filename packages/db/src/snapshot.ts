import type {
  Communication,
  DepartmentFolder,
  DocumentRecord,
  FolderPermission,
  Project,
  Tenant,
  WorkflowTask,
  WorkspaceSnapshot,
  WorkspaceUser
} from "@nexusref/domain";
import { prisma } from "./client";

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export async function loadFullSnapshot(): Promise<WorkspaceSnapshot> {
  const [tenants, projects, users, folders, folderPermissions, communications, documents, workflowTasks] =
    await Promise.all([
      prisma.tenant.findMany(),
      prisma.project.findMany(),
      prisma.workspaceUser.findMany(),
      prisma.departmentFolder.findMany(),
      prisma.folderPermission.findMany(),
      prisma.communication.findMany(),
      prisma.documentRecord.findMany(),
      prisma.workflowTask.findMany()
    ]);

  const mappedTenants: Tenant[] = tenants.map((row) => ({
    id: row.id,
    name: row.name,
    code: row.code,
    region: row.region as Tenant["region"],
    compliance: row.compliance
  }));

  const mappedProjects: Project[] = projects.map((row) => ({
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    code: row.code,
    status: row.status as Project["status"],
    owner: row.owner,
    lastActivity: row.lastActivity.toISOString()
  }));

  const mappedUsers: WorkspaceUser[] = users.map((row) => ({
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    email: row.email,
    role: row.role as WorkspaceUser["role"]
  }));

  const mappedFolders: DepartmentFolder[] = folders.map((row) => ({
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    department: row.department as DepartmentFolder["department"],
    name: row.name,
    ownerRole: row.ownerRole,
    description: row.description,
    confidentiality: row.confidentiality as DepartmentFolder["confidentiality"]
  }));

  const mappedPermissions: FolderPermission[] = folderPermissions.map((row) => ({
    userId: row.userId,
    folderId: row.folderId,
    access: row.access as FolderPermission["access"]
  }));

  const mappedCommunications: Communication[] = communications.map((row) => ({
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    folderId: row.folderId,
    kind: row.kind as Communication["kind"],
    subject: row.subject,
    participants: row.participants,
    preview: row.preview,
    reference: row.reference ?? undefined,
    priority: row.priority as Communication["priority"],
    updatedAt: row.updatedAt.toISOString()
  }));

  const mappedDocuments: DocumentRecord[] = documents.map((row) => ({
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    folderId: row.folderId,
    title: row.title,
    reference: row.reference,
    type: row.type as DocumentRecord["type"],
    version: row.version,
    status: row.status as DocumentRecord["status"],
    tags: row.tags,
    updatedAt: row.updatedAt.toISOString(),
    storageKey: row.storageKey ?? undefined,
    mimeType: row.mimeType ?? undefined,
    sizeBytes: row.sizeBytes ?? undefined
  }));

  const mappedTasks: WorkflowTask[] = workflowTasks.map((row) => ({
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    folderId: row.folderId,
    documentId: row.documentId,
    title: row.title,
    status: row.status as WorkflowTask["status"],
    assignedUserId: row.assignedUserId,
    requiredRole: row.requiredRole as WorkflowTask["requiredRole"],
    dueAt: row.dueAt.toISOString(),
    risk: row.risk as WorkflowTask["risk"],
    nextAction: row.nextAction
  }));

  return {
    tenants: mappedTenants,
    projects: mappedProjects,
    users: mappedUsers,
    folders: mappedFolders,
    folderPermissions: mappedPermissions,
    communications: mappedCommunications,
    documents: mappedDocuments,
    workflowTasks: mappedTasks
  };
}
