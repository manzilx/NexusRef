import { workspaceSnapshot } from "@nexusref/domain";
import { prisma } from "./client.js";

async function main(): Promise<void> {
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.workflowTask.deleteMany(),
    prisma.documentRecord.deleteMany(),
    prisma.communication.deleteMany(),
    prisma.folderPermission.deleteMany(),
    prisma.departmentFolder.deleteMany(),
    prisma.project.deleteMany(),
    prisma.workspaceUser.deleteMany(),
    prisma.tenant.deleteMany()
  ]);

  const snap = workspaceSnapshot;

  for (const tenant of snap.tenants) {
    await prisma.tenant.create({
      data: {
        id: tenant.id,
        name: tenant.name,
        code: tenant.code,
        region: tenant.region,
        compliance: tenant.compliance
      }
    });
  }

  for (const project of snap.projects) {
    await prisma.project.create({
      data: {
        id: project.id,
        tenantId: project.tenantId,
        name: project.name,
        code: project.code,
        status: project.status,
        owner: project.owner,
        lastActivity: new Date(project.lastActivity)
      }
    });
  }

  for (const user of snap.users) {
    await prisma.workspaceUser.create({
      data: {
        id: user.id,
        tenantId: user.tenantId,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  }

  for (const folder of snap.folders) {
    await prisma.departmentFolder.create({
      data: {
        id: folder.id,
        tenantId: folder.tenantId,
        projectId: folder.projectId,
        department: folder.department,
        name: folder.name,
        ownerRole: folder.ownerRole,
        description: folder.description,
        confidentiality: folder.confidentiality
      }
    });
  }

  for (const permission of snap.folderPermissions) {
    await prisma.folderPermission.create({
      data: {
        userId: permission.userId,
        folderId: permission.folderId,
        access: permission.access
      }
    });
  }

  for (const communication of snap.communications) {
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

  for (const document of snap.documents) {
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
        updatedAt: new Date(document.updatedAt)
      }
    });
  }

  for (const task of snap.workflowTasks) {
    await prisma.workflowTask.create({
      data: {
        id: task.id,
        tenantId: task.tenantId,
        projectId: task.projectId,
        folderId: task.folderId,
        documentId: task.documentId,
        title: task.title,
        status: task.status,
        assignedUserId: task.assignedUserId,
        requiredRole: task.requiredRole,
        dueAt: new Date(task.dueAt),
        risk: task.risk,
        nextAction: task.nextAction
      }
    });
  }

  console.log("NexusRef seed completed.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
