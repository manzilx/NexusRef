export type Tenant = {
  id: string;
  name: string;
  code: string;
  region: "US" | "EU" | "IN";
  compliance: string[];
};

export type Project = {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  status: "Active" | "At Risk" | "Closing";
  owner: string;
  lastActivity: string;
};

export type WorkspaceRole =
  | "Business Admin"
  | "Project Leader"
  | "Contract Manager"
  | "Quality Manager"
  | "Supply Chain Manager"
  | "Engineering Manager"
  | "Finance Manager"
  | "Auditor";

export type WorkspaceUser = {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  role: WorkspaceRole;
};

export type CommunicationKind = "Email" | "Letter" | "Chat" | "Meeting";

export type DepartmentKey =
  | "project-leadership"
  | "contracts"
  | "quality"
  | "supply-chain"
  | "engineering"
  | "finance"
  | "hse"
  | "client-correspondence";

export type DepartmentFolder = {
  id: string;
  tenantId: string;
  projectId: string;
  department: DepartmentKey;
  name: string;
  ownerRole: string;
  description: string;
  confidentiality: "Project" | "Restricted" | "External";
};

export type FolderAccessLevel = "Read" | "Write" | "Approve" | "Admin";

export type FolderPermission = {
  userId: string;
  folderId: string;
  access: FolderAccessLevel;
};

export type Communication = {
  id: string;
  tenantId: string;
  projectId: string;
  folderId: string;
  kind: CommunicationKind;
  subject: string;
  participants: string[];
  preview: string;
  reference?: string;
  priority: "Normal" | "High" | "Critical";
  updatedAt: string;
};

export type DocumentRecord = {
  id: string;
  tenantId: string;
  projectId: string;
  folderId: string;
  title: string;
  reference: string;
  type: "Contract" | "Letter" | "Invoice" | "Memo" | "Minutes";
  version: number;
  status: "Draft" | "In Review" | "Approved" | "Signed";
  tags: string[];
  updatedAt: string;
  /** Relative path under app upload root (tenantId/docId/filename). */
  storageKey?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
};

export type DocumentMetadataPatch = {
  title?: string;
  status?: DocumentRecord["status"];
  tags?: string[];
};

export function isDocumentRecordStatus(value: unknown): value is DocumentRecord["status"] {
  return value === "Draft" || value === "In Review" || value === "Approved" || value === "Signed";
}

export function parseDocumentMetadataPatch(value: unknown): DocumentMetadataPatch | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  const patch: DocumentMetadataPatch = {};

  if (typeof candidate.title === "string" && candidate.title.trim().length > 0) {
    patch.title = candidate.title.trim();
  }

  if (candidate.status !== undefined) {
    if (!isDocumentRecordStatus(candidate.status)) {
      return null;
    }

    patch.status = candidate.status;
  }

  if (candidate.tags !== undefined) {
    if (!Array.isArray(candidate.tags) || !candidate.tags.every((item) => typeof item === "string")) {
      return null;
    }

    patch.tags = candidate.tags.map((item) => item.trim()).filter(Boolean);
  }

  if (Object.keys(patch).length === 0) {
    return null;
  }

  return patch;
}

export type WorkflowStatus = "Drafting" | "Department Review" | "Manager Approval" | "Ready to Send" | "Blocked";

export type WorkflowTask = {
  id: string;
  tenantId: string;
  projectId: string;
  folderId: string;
  documentId: string;
  title: string;
  status: WorkflowStatus;
  assignedUserId: string;
  requiredRole: WorkspaceRole;
  dueAt: string;
  risk: "Low" | "Medium" | "High";
  nextAction: string;
};

export type CommunicationDraftRequest = {
  tenantId: string;
  projectId: string;
  folderId: string;
  userId: string;
  kind: "Email" | "Letter" | "Memo";
  subject: string;
  audience: string;
  context: string;
};

export type CreateCommunicationRequest = {
  tenantId: string;
  projectId: string;
  folderId: string;
  userId: string;
  kind: CommunicationKind;
  subject: string;
  preview: string;
  participants?: string[];
  priority?: Communication["priority"];
};

export type CommunicationDraft = {
  reference: string;
  subject: string;
  folderName: string;
  createdBy: string;
  recipients: string[];
  body: string[];
  sourceSummary: string[];
  requiredApproval: boolean;
};

export type ReferenceInput = {
  tenantCode: string;
  projectCode: string;
  type: "LET" | "MEM" | "INV" | "CON" | "MIN";
  year: number;
  sequence: number;
  version: number;
};

export type WorkspaceSnapshot = {
  tenants: Tenant[];
  projects: Project[];
  users: WorkspaceUser[];
  folders: DepartmentFolder[];
  folderPermissions: FolderPermission[];
  communications: Communication[];
  documents: DocumentRecord[];
  workflowTasks: WorkflowTask[];
};

export type AuditLogEntry = {
  id: string;
  tenantId: string;
  userId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
};

const AUDIT_ACTION_LABELS: Record<string, string> = {
  "document.uploaded": "Document uploaded",
  "document.updated": "Document metadata updated",
  "document.deleted": "Document removed",
  "communication.created": "Inbox thread created",
  "communication.draft_posted": "AI draft posted to inbox",
  "workflow.status_changed": "Approval task updated"
};

export function getAuditActionLabel(action: string): string {
  if (AUDIT_ACTION_LABELS[action]) {
    return AUDIT_ACTION_LABELS[action];
  }

  return action
    .replace(/_/g, " ")
    .replace(/\./g, " · ")
    .replace(/\s+/g, " ")
    .trim();
}

export function getAuditEntryDetail(entry: AuditLogEntry): string | null {
  const metadata = entry.metadata;

  if (!metadata || typeof metadata !== "object") {
    return null;
  }

  const reference = typeof metadata.reference === "string" ? metadata.reference : null;
  const title = typeof metadata.title === "string" ? metadata.title : null;
  const subject = typeof metadata.subject === "string" ? metadata.subject : null;

  switch (entry.action) {
    case "workflow.status_changed": {
      const fromStatus = typeof metadata.from === "string" ? metadata.from : null;
      const toStatus = typeof metadata.to === "string" ? metadata.to : null;
      const taskTitle = typeof metadata.title === "string" ? metadata.title : "Task";

      if (fromStatus && toStatus) {
        return `${taskTitle}: ${fromStatus} → ${toStatus}`;
      }

      return taskTitle;
    }

    case "communication.created":
    case "communication.draft_posted": {
      const parts = [subject, reference].filter(Boolean);
      return parts.length > 0 ? parts.join(" · ") : null;
    }

    case "document.uploaded":
    case "document.updated":
    case "document.deleted": {
      const parts = [title, reference].filter(Boolean);
      return parts.length > 0 ? parts.join(" · ") : null;
    }

    default:
      return reference ?? title ?? subject ?? null;
  }
}

export function getAuditActorDisplay(snapshot: WorkspaceSnapshot, userId: string | null): string {
  if (!userId) {
    return "System";
  }

  const user = getUserById(snapshot, userId);

  if (user) {
    return user.name;
  }

  return userId.length > 12 ? `${userId.slice(0, 8)}…` : userId;
}

export type SearchInput = {
  query: string;
  tenantId?: string;
  projectId?: string;
  folderId?: string;
  userId?: string;
};

export type SearchResult = {
  folders: DepartmentFolder[];
  communications: Communication[];
  documents: DocumentRecord[];
};

export const workspaceSnapshot: WorkspaceSnapshot = {
  tenants: [
    {
      id: "tenant-acme",
      name: "Acme Infrastructure",
      code: "ACME",
      region: "IN",
      compliance: ["SOC2", "ISO27001", "GDPR-ready"]
    },
    {
      id: "tenant-nova",
      name: "Nova Legal Partners",
      code: "NOVA",
      region: "EU",
      compliance: ["GDPR", "ISO27001"]
    }
  ],
  projects: [
    {
      id: "proj-metro",
      tenantId: "tenant-acme",
      name: "Metro Rail Package 4",
      code: "MRP4",
      status: "Active",
      owner: "Priya Menon",
      lastActivity: "2026-04-28T09:30:00+05:30"
    },
    {
      id: "proj-grid",
      tenantId: "tenant-acme",
      name: "Grid Modernization",
      code: "GRID",
      status: "At Risk",
      owner: "Raj Sharma",
      lastActivity: "2026-04-27T16:10:00+05:30"
    },
    {
      id: "proj-lease",
      tenantId: "tenant-nova",
      name: "Lease Portfolio Review",
      code: "LEASE",
      status: "Closing",
      owner: "Emma Wright",
      lastActivity: "2026-04-26T14:40:00+02:00"
    }
  ],
  users: [
    {
      id: "user-priya",
      tenantId: "tenant-acme",
      name: "Priya Menon",
      email: "priya@acme.example",
      role: "Project Leader"
    },
    {
      id: "user-anand",
      tenantId: "tenant-acme",
      name: "Anand Rao",
      email: "anand@acme.example",
      role: "Contract Manager"
    },
    {
      id: "user-kavita",
      tenantId: "tenant-acme",
      name: "Kavita Iyer",
      email: "kavita@acme.example",
      role: "Quality Manager"
    },
    {
      id: "user-raj",
      tenantId: "tenant-acme",
      name: "Raj Sharma",
      email: "raj@acme.example",
      role: "Supply Chain Manager"
    },
    {
      id: "user-meera",
      tenantId: "tenant-acme",
      name: "Meera Kulkarni",
      email: "meera@acme.example",
      role: "Engineering Manager"
    },
    {
      id: "user-farhan",
      tenantId: "tenant-acme",
      name: "Farhan Ali",
      email: "farhan@acme.example",
      role: "Finance Manager"
    },
    {
      id: "user-emma",
      tenantId: "tenant-nova",
      name: "Emma Wright",
      email: "emma@nova.example",
      role: "Contract Manager"
    }
  ],
  folders: [
    {
      id: "folder-metro-leadership",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      department: "project-leadership",
      name: "Project Leader",
      ownerRole: "Project Leader",
      description: "Project decisions, client commitments, meeting minutes, and executive actions.",
      confidentiality: "Project"
    },
    {
      id: "folder-metro-contracts",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      department: "contracts",
      name: "Contract Manager",
      ownerRole: "Contract Manager",
      description: "Contract notices, claims, amendments, commercial correspondence, and reference-controlled letters.",
      confidentiality: "Restricted"
    },
    {
      id: "folder-metro-quality",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      department: "quality",
      name: "Quality",
      ownerRole: "Quality Manager",
      description: "Inspection records, non-conformance reports, ITPs, and quality approval trails.",
      confidentiality: "Project"
    },
    {
      id: "folder-metro-supply-chain",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      department: "supply-chain",
      name: "Supply Chain",
      ownerRole: "Supply Chain Manager",
      description: "Vendor communication, procurement status, delivery deviations, and expediting records.",
      confidentiality: "Project"
    },
    {
      id: "folder-metro-engineering",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      department: "engineering",
      name: "Engineering",
      ownerRole: "Engineering Manager",
      description: "Drawings, technical queries, design approvals, and engineering change communication.",
      confidentiality: "Project"
    },
    {
      id: "folder-metro-finance",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      department: "finance",
      name: "Finance & Commercial",
      ownerRole: "Finance Manager",
      description: "Invoices, milestone billing, retention, cash collection notes, and commercial approvals.",
      confidentiality: "Restricted"
    },
    {
      id: "folder-grid-supply-chain",
      tenantId: "tenant-acme",
      projectId: "proj-grid",
      department: "supply-chain",
      name: "Supply Chain",
      ownerRole: "Supply Chain Manager",
      description: "Vendor communication, procurement status, delivery deviations, and expediting records.",
      confidentiality: "Project"
    },
    {
      id: "folder-grid-engineering",
      tenantId: "tenant-acme",
      projectId: "proj-grid",
      department: "engineering",
      name: "Engineering",
      ownerRole: "Engineering Manager",
      description: "Technical reviews, engineering approvals, and design issue correspondence.",
      confidentiality: "Project"
    },
    {
      id: "folder-lease-contracts",
      tenantId: "tenant-nova",
      projectId: "proj-lease",
      department: "contracts",
      name: "Contract Manager",
      ownerRole: "Contract Manager",
      description: "Lease agreements, clause exceptions, counterparty correspondence, and signature records.",
      confidentiality: "Restricted"
    }
  ],
  folderPermissions: [
    { userId: "user-priya", folderId: "folder-metro-leadership", access: "Admin" },
    { userId: "user-priya", folderId: "folder-metro-contracts", access: "Approve" },
    { userId: "user-priya", folderId: "folder-metro-quality", access: "Read" },
    { userId: "user-priya", folderId: "folder-metro-supply-chain", access: "Read" },
    { userId: "user-priya", folderId: "folder-metro-engineering", access: "Read" },
    { userId: "user-priya", folderId: "folder-metro-finance", access: "Read" },
    { userId: "user-anand", folderId: "folder-metro-contracts", access: "Admin" },
    { userId: "user-anand", folderId: "folder-metro-finance", access: "Read" },
    { userId: "user-kavita", folderId: "folder-metro-quality", access: "Admin" },
    { userId: "user-kavita", folderId: "folder-metro-engineering", access: "Read" },
    { userId: "user-raj", folderId: "folder-metro-supply-chain", access: "Admin" },
    { userId: "user-raj", folderId: "folder-grid-supply-chain", access: "Admin" },
    { userId: "user-meera", folderId: "folder-metro-engineering", access: "Admin" },
    { userId: "user-meera", folderId: "folder-grid-engineering", access: "Admin" },
    { userId: "user-farhan", folderId: "folder-metro-finance", access: "Admin" },
    { userId: "user-farhan", folderId: "folder-metro-contracts", access: "Read" },
    { userId: "user-emma", folderId: "folder-lease-contracts", access: "Admin" }
  ],
  communications: [
    {
      id: "comm-001",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      folderId: "folder-metro-contracts",
      kind: "Letter",
      subject: "Formal notice for revised milestone certification",
      participants: ["Priya Menon", "Client PMO", "Contracts Desk"],
      preview: "AI detected that the certification delay affects invoice readiness and recommends attaching the latest site progress memo.",
      reference: "ACME-MRP4-LET-2026-0042-v1",
      priority: "High",
      updatedAt: "2026-04-28T09:30:00+05:30"
    },
    {
      id: "comm-002",
      tenantId: "tenant-acme",
      projectId: "proj-grid",
      folderId: "folder-grid-supply-chain",
      kind: "Email",
      subject: "Vendor transformer delivery variance",
      participants: ["Raj Sharma", "Vendor XYZ", "Procurement"],
      preview: "Thread has 14 messages, 3 attachments, and one unresolved commercial deviation.",
      priority: "Critical",
      updatedAt: "2026-04-27T16:10:00+05:30"
    },
    {
      id: "comm-003",
      tenantId: "tenant-nova",
      projectId: "proj-lease",
      folderId: "folder-lease-contracts",
      kind: "Meeting",
      subject: "Counterparty review and clause exceptions",
      participants: ["Emma Wright", "Client Legal", "External Counsel"],
      preview: "Meeting minutes were transcribed, tagged, and linked to the lease review folder.",
      reference: "NOVA-LEASE-MIN-2026-0011-v2",
      priority: "Normal",
      updatedAt: "2026-04-26T14:40:00+02:00"
    }
  ],
  documents: [
    {
      id: "doc-001",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      folderId: "folder-metro-contracts",
      title: "Milestone Certification Letter",
      reference: "ACME-MRP4-LET-2026-0042-v1",
      type: "Letter",
      version: 1,
      status: "In Review",
      tags: ["milestone", "invoice-readiness", "client-notice"],
      updatedAt: "2026-04-28T09:42:00+05:30"
    },
    {
      id: "doc-002",
      tenantId: "tenant-acme",
      projectId: "proj-grid",
      folderId: "folder-grid-supply-chain",
      title: "Transformer Delivery Deviation Memo",
      reference: "ACME-GRID-MEM-2026-0019-v3",
      type: "Memo",
      version: 3,
      status: "Approved",
      tags: ["vendor", "risk", "procurement"],
      updatedAt: "2026-04-27T18:20:00+05:30"
    },
    {
      id: "doc-003",
      tenantId: "tenant-nova",
      projectId: "proj-lease",
      folderId: "folder-lease-contracts",
      title: "Lease Exception Register",
      reference: "NOVA-LEASE-CON-2026-0007-v4",
      type: "Contract",
      version: 4,
      status: "Signed",
      tags: ["lease", "legal", "signed"],
      updatedAt: "2026-04-26T16:05:00+02:00"
    },
    {
      id: "doc-004",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      folderId: "folder-metro-quality",
      title: "Concrete Pour Inspection Report",
      reference: "ACME-MRP4-MEM-2026-0020-v1",
      type: "Memo",
      version: 1,
      status: "Approved",
      tags: ["quality", "inspection", "civil"],
      updatedAt: "2026-04-28T08:20:00+05:30"
    },
    {
      id: "doc-005",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      folderId: "folder-metro-engineering",
      title: "Station HVAC Design Query Response",
      reference: "ACME-MRP4-LET-2026-0038-v2",
      type: "Letter",
      version: 2,
      status: "In Review",
      tags: ["engineering", "technical-query", "design"],
      updatedAt: "2026-04-27T17:10:00+05:30"
    },
    {
      id: "doc-006",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      folderId: "folder-metro-supply-chain",
      title: "Escalator Package Delivery Schedule",
      reference: "ACME-MRP4-MEM-2026-0021-v1",
      type: "Memo",
      version: 1,
      status: "Draft",
      tags: ["supply-chain", "vendor", "delivery"],
      updatedAt: "2026-04-27T11:45:00+05:30"
    },
    {
      id: "doc-007",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      folderId: "folder-metro-finance",
      title: "Milestone Billing Readiness Note",
      reference: "ACME-MRP4-INV-2026-0014-v1",
      type: "Invoice",
      version: 1,
      status: "Draft",
      tags: ["finance", "billing", "milestone"],
      updatedAt: "2026-04-28T10:05:00+05:30"
    }
  ],
  workflowTasks: [
    {
      id: "task-contract-review",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      folderId: "folder-metro-contracts",
      documentId: "doc-001",
      title: "Review milestone certification letter before client issue",
      status: "Manager Approval",
      assignedUserId: "user-anand",
      requiredRole: "Contract Manager",
      dueAt: "2026-04-29T17:00:00+05:30",
      risk: "High",
      nextAction: "Confirm claim language, reference number, and attachments."
    },
    {
      id: "task-quality-approval",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      folderId: "folder-metro-quality",
      documentId: "doc-004",
      title: "Archive approved concrete pour inspection report",
      status: "Ready to Send",
      assignedUserId: "user-kavita",
      requiredRole: "Quality Manager",
      dueAt: "2026-04-28T18:00:00+05:30",
      risk: "Low",
      nextAction: "Publish report to client-visible quality register."
    },
    {
      id: "task-engineering-query",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      folderId: "folder-metro-engineering",
      documentId: "doc-005",
      title: "Resolve station HVAC design query response",
      status: "Department Review",
      assignedUserId: "user-meera",
      requiredRole: "Engineering Manager",
      dueAt: "2026-04-30T15:00:00+05:30",
      risk: "Medium",
      nextAction: "Validate technical response with design team before contract review."
    },
    {
      id: "task-supply-delivery",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      folderId: "folder-metro-supply-chain",
      documentId: "doc-006",
      title: "Complete escalator package delivery schedule",
      status: "Drafting",
      assignedUserId: "user-raj",
      requiredRole: "Supply Chain Manager",
      dueAt: "2026-04-29T12:00:00+05:30",
      risk: "Medium",
      nextAction: "Attach vendor commitment dates and logistics constraints."
    },
    {
      id: "task-finance-billing",
      tenantId: "tenant-acme",
      projectId: "proj-metro",
      folderId: "folder-metro-finance",
      documentId: "doc-007",
      title: "Validate milestone billing readiness note",
      status: "Department Review",
      assignedUserId: "user-farhan",
      requiredRole: "Finance Manager",
      dueAt: "2026-04-29T10:00:00+05:30",
      risk: "High",
      nextAction: "Confirm invoice dependencies and retention terms."
    }
  ]
};

export function generateReference(input: ReferenceInput): string {
  const sequence = input.sequence.toString().padStart(4, "0");

  return `${input.tenantCode}-${input.projectCode}-${input.type}-${input.year}-${sequence}-v${input.version}`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function maxSequenceForReferencePrefix(
  snapshot: WorkspaceSnapshot,
  tenantCode: string,
  projectCode: string,
  type: ReferenceInput["type"],
  year: number
): number {
  const pattern = new RegExp(
    `^${escapeRegExp(tenantCode)}-${escapeRegExp(projectCode)}-${escapeRegExp(type)}-${year}-(\\d{4})-v\\d+$`
  );
  let max = 0;

  for (const document of snapshot.documents) {
    const match = document.reference.match(pattern);

    if (match) {
      max = Math.max(max, Number.parseInt(match[1]!, 10));
    }
  }

  for (const communication of snapshot.communications) {
    if (!communication.reference) {
      continue;
    }

    const match = communication.reference.match(pattern);

    if (match) {
      max = Math.max(max, Number.parseInt(match[1]!, 10));
    }
  }

  return max;
}

export type DraftReferenceParams = {
  sequence: number;
  year: number;
  version?: number;
};

export function getReferenceTypeForDraft(kind: CommunicationDraftRequest["kind"]): ReferenceInput["type"] {
  if (kind === "Email") {
    return "MEM";
  }

  if (kind === "Memo") {
    return "MEM";
  }

  return "LET";
}

export function getProjectsForTenant(snapshot: WorkspaceSnapshot, tenantId: string): Project[] {
  return snapshot.projects.filter((project) => project.tenantId === tenantId);
}

export function getUsersForTenant(snapshot: WorkspaceSnapshot, tenantId: string): WorkspaceUser[] {
  return snapshot.users.filter((user) => user.tenantId === tenantId);
}

export function getUserById(snapshot: WorkspaceSnapshot, userId: string): WorkspaceUser | undefined {
  return snapshot.users.find((user) => user.id === userId);
}

export function userBelongsToTenant(snapshot: WorkspaceSnapshot, userId: string, tenantId: string): boolean {
  const user = getUserById(snapshot, userId);

  return Boolean(user && user.tenantId === tenantId);
}

export function getCommunicationsForProject(snapshot: WorkspaceSnapshot, projectId: string): Communication[] {
  return snapshot.communications.filter((communication) => communication.projectId === projectId);
}

export function getDocumentsForProject(snapshot: WorkspaceSnapshot, projectId: string): DocumentRecord[] {
  return snapshot.documents.filter((document) => document.projectId === projectId);
}

export function getFoldersForProject(snapshot: WorkspaceSnapshot, projectId: string): DepartmentFolder[] {
  return snapshot.folders.filter((folder) => folder.projectId === projectId);
}

export function getFolderById(snapshot: WorkspaceSnapshot, folderId: string): DepartmentFolder | undefined {
  return snapshot.folders.find((folder) => folder.id === folderId);
}

export function getFolderPermissionForUser(
  snapshot: WorkspaceSnapshot,
  userId: string | undefined,
  folderId: string
): FolderPermission | undefined {
  if (!userId) {
    return undefined;
  }

  return snapshot.folderPermissions.find((permission) => permission.userId === userId && permission.folderId === folderId);
}

export function canWriteToFolder(permission: FolderPermission | undefined): boolean {
  return Boolean(permission && ["Write", "Approve", "Admin"].includes(permission.access));
}

export function canReadFolder(permission: FolderPermission | undefined): boolean {
  return Boolean(permission && ["Read", "Write", "Approve", "Admin"].includes(permission.access));
}

export function getVisibleFoldersForUser(
  snapshot: WorkspaceSnapshot,
  projectId: string,
  userId: string | undefined
): DepartmentFolder[] {
  const projectFolders = getFoldersForProject(snapshot, projectId);

  if (!userId) {
    return projectFolders;
  }

  const accessibleFolderIds = new Set(
    snapshot.folderPermissions.filter((permission) => permission.userId === userId).map((permission) => permission.folderId)
  );

  return projectFolders.filter((folder) => accessibleFolderIds.has(folder.id));
}

export function getWorkflowTasksForProject(snapshot: WorkspaceSnapshot, projectId: string): WorkflowTask[] {
  return snapshot.workflowTasks.filter((task) => task.projectId === projectId);
}

export function getVisibleWorkflowTasks(
  snapshot: WorkspaceSnapshot,
  input: { projectId?: string; folderId?: string; userId?: string }
): WorkflowTask[] {
  const projectScopedTasks = input.projectId
    ? snapshot.workflowTasks.filter((task) => task.projectId === input.projectId)
    : snapshot.workflowTasks;
  const accessibleFolderIds = input.userId
    ? new Set(
        snapshot.folderPermissions
          .filter((permission) => permission.userId === input.userId)
          .map((permission) => permission.folderId)
      )
    : undefined;
  const permissionScopedTasks = accessibleFolderIds
    ? projectScopedTasks.filter((task) => accessibleFolderIds.has(task.folderId))
    : projectScopedTasks;

  return input.folderId
    ? permissionScopedTasks.filter((task) => task.folderId === input.folderId)
    : permissionScopedTasks;
}

export const WORKFLOW_STATUS_PIPELINE: WorkflowTask["status"][] = [
  "Drafting",
  "Department Review",
  "Manager Approval",
  "Ready to Send"
];

export function getNextWorkflowStatus(status: WorkflowTask["status"]): WorkflowTask["status"] | null {
  if (status === "Blocked") {
    return null;
  }

  const index = WORKFLOW_STATUS_PIPELINE.indexOf(status);

  if (index < 0 || index >= WORKFLOW_STATUS_PIPELINE.length - 1) {
    return null;
  }

  return WORKFLOW_STATUS_PIPELINE[index + 1]!;
}

export function canUserUpdateWorkflowTask(snapshot: WorkspaceSnapshot, userId: string, task: WorkflowTask): boolean {
  if (!userId) {
    return false;
  }

  if (task.assignedUserId === userId) {
    return true;
  }

  const permission = getFolderPermissionForUser(snapshot, userId, task.folderId);

  return permission?.access === "Admin" || permission?.access === "Approve";
}

export function isWorkflowTaskStatus(value: unknown): value is WorkflowTask["status"] {
  return (
    value === "Drafting" ||
    value === "Department Review" ||
    value === "Manager Approval" ||
    value === "Ready to Send" ||
    value === "Blocked"
  );
}

export function isWorkflowPatchBody(
  value: unknown
): value is { taskId: string; userId: string; status: WorkflowTask["status"] } {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as { taskId?: unknown; userId?: unknown; status?: unknown };

  return (
    typeof candidate.taskId === "string" &&
    typeof candidate.userId === "string" &&
    isWorkflowTaskStatus(candidate.status)
  );
}

export function referenceTypeForCommunicationKind(kind: CommunicationKind): ReferenceInput["type"] {
  if (kind === "Letter") {
    return "LET";
  }

  if (kind === "Meeting") {
    return "MIN";
  }

  return "MEM";
}

export function isCreateCommunicationRequest(value: unknown): value is CreateCommunicationRequest {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<CreateCommunicationRequest>;
  const allowedKinds: CommunicationKind[] = ["Email", "Letter", "Chat", "Meeting"];
  const allowedPriority: Communication["priority"][] = ["Normal", "High", "Critical"];

  if (
    typeof candidate.tenantId !== "string" ||
    typeof candidate.projectId !== "string" ||
    typeof candidate.folderId !== "string" ||
    typeof candidate.userId !== "string" ||
    typeof candidate.kind !== "string" ||
    !allowedKinds.includes(candidate.kind as CommunicationKind) ||
    typeof candidate.subject !== "string" ||
    candidate.subject.trim().length < 2 ||
    typeof candidate.preview !== "string" ||
    candidate.preview.trim().length < 1
  ) {
    return false;
  }

  if (candidate.participants !== undefined) {
    if (!Array.isArray(candidate.participants) || !candidate.participants.every((item) => typeof item === "string")) {
      return false;
    }
  }

  if (candidate.priority !== undefined && !allowedPriority.includes(candidate.priority)) {
    return false;
  }

  return true;
}

export function isCommunicationDraftRequest(value: unknown): value is CommunicationDraftRequest {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<CommunicationDraftRequest>;

  return (
    typeof candidate.tenantId === "string" &&
    typeof candidate.projectId === "string" &&
    typeof candidate.folderId === "string" &&
    typeof candidate.userId === "string" &&
    (candidate.kind === "Email" || candidate.kind === "Letter" || candidate.kind === "Memo") &&
    typeof candidate.subject === "string" &&
    candidate.subject.trim().length > 2 &&
    typeof candidate.audience === "string" &&
    candidate.audience.trim().length > 0 &&
    typeof candidate.context === "string" &&
    candidate.context.trim().length > 0
  );
}

export function createCommunicationDraft(
  snapshot: WorkspaceSnapshot,
  request: CommunicationDraftRequest,
  referenceParams: DraftReferenceParams
): CommunicationDraft {
  const tenant = snapshot.tenants.find((item) => item.id === request.tenantId);
  const project = snapshot.projects.find((item) => item.id === request.projectId);
  const folder = snapshot.folders.find((item) => item.id === request.folderId);
  const user = snapshot.users.find((item) => item.id === request.userId);
  const permission = getFolderPermissionForUser(snapshot, request.userId, request.folderId);

  if (!tenant || !project || !folder || !user) {
    throw new Error("Draft request references an unknown tenant, project, folder, or user.");
  }

  if (!canWriteToFolder(permission)) {
    throw new Error("Selected user does not have write access to this department folder.");
  }

  const reference = generateReference({
    tenantCode: tenant.code,
    projectCode: project.code,
    type: getReferenceTypeForDraft(request.kind),
    year: referenceParams.year,
    sequence: referenceParams.sequence,
    version: referenceParams.version ?? 1
  });
  const relatedDocuments = snapshot.documents
    .filter((document) => document.folderId === request.folderId)
    .slice(0, 3)
    .map((document) => `${document.reference}: ${document.title}`);
  const relatedTasks = snapshot.workflowTasks
    .filter((task) => task.folderId === request.folderId)
    .slice(0, 2)
    .map((task) => `${task.status}: ${task.nextAction}`);

  return {
    reference,
    subject: request.subject.trim(),
    folderName: folder.name,
    createdBy: `${user.name} (${user.role})`,
    recipients: request.audience
      .split(",")
      .map((recipient) => recipient.trim())
      .filter(Boolean),
    body: [
      `Reference: ${reference}`,
      `Subject: ${request.subject.trim()}`,
      `Dear ${request.audience.split(",")[0]?.trim() || "Team"},`,
      `This ${request.kind.toLowerCase()} is issued from the ${folder.name} folder for ${project.name}.`,
      request.context.trim(),
      "Please review the attached records and confirm the required action or approval status.",
      `Regards, ${user.name}`
    ],
    sourceSummary: [
      `Grounded in ${folder.name} department data for ${project.name}.`,
      relatedDocuments.length > 0 ? `Related documents: ${relatedDocuments.join("; ")}` : "No related documents found.",
      relatedTasks.length > 0 ? `Open workflow context: ${relatedTasks.join("; ")}` : "No open workflow tasks found."
    ],
    requiredApproval: permission?.access !== "Admin"
  };
}

export function searchWorkspace(snapshot: WorkspaceSnapshot, input: SearchInput): SearchResult {
  const normalizedQuery = input.query.trim().toLowerCase();
  const tenantScopedCommunications = input.tenantId
    ? snapshot.communications.filter((communication) => communication.tenantId === input.tenantId)
    : snapshot.communications;
  const tenantScopedDocuments = input.tenantId
    ? snapshot.documents.filter((document) => document.tenantId === input.tenantId)
    : snapshot.documents;
  const projectScopedCommunications = input.projectId
    ? tenantScopedCommunications.filter((communication) => communication.projectId === input.projectId)
    : tenantScopedCommunications;
  const projectScopedDocuments = input.projectId
    ? tenantScopedDocuments.filter((document) => document.projectId === input.projectId)
    : tenantScopedDocuments;
  const tenantScopedFolders = input.tenantId
    ? snapshot.folders.filter((folder) => folder.tenantId === input.tenantId)
    : snapshot.folders;
  const projectScopedFolders = input.projectId
    ? tenantScopedFolders.filter((folder) => folder.projectId === input.projectId)
    : tenantScopedFolders;
  const accessibleFolderIds = input.userId
    ? new Set(
        snapshot.folderPermissions
          .filter((permission) => permission.userId === input.userId)
          .map((permission) => permission.folderId)
      )
    : undefined;
  const permissionScopedFolders = accessibleFolderIds
    ? projectScopedFolders.filter((folder) => accessibleFolderIds.has(folder.id))
    : projectScopedFolders;
  const permissionScopedCommunications = accessibleFolderIds
    ? projectScopedCommunications.filter((communication) => accessibleFolderIds.has(communication.folderId))
    : projectScopedCommunications;
  const permissionScopedDocuments = accessibleFolderIds
    ? projectScopedDocuments.filter((document) => accessibleFolderIds.has(document.folderId))
    : projectScopedDocuments;
  const folderScopedCommunications = input.folderId
    ? permissionScopedCommunications.filter((communication) => communication.folderId === input.folderId)
    : permissionScopedCommunications;
  const folderScopedDocuments = input.folderId
    ? permissionScopedDocuments.filter((document) => document.folderId === input.folderId)
    : permissionScopedDocuments;
  const folderScopedFolders = input.folderId
    ? permissionScopedFolders.filter((folder) => folder.id === input.folderId)
    : permissionScopedFolders;
  const describeFolder = (folderId: string) => {
    const folder = snapshot.folders.find((candidate) => candidate.id === folderId);

    return folder ? `${folder.name} ${folder.ownerRole} ${folder.department} ${folder.description}` : "";
  };

  if (!normalizedQuery) {
    return {
      folders: folderScopedFolders,
      communications: folderScopedCommunications,
      documents: folderScopedDocuments
    };
  }

  return {
    folders: folderScopedFolders.filter((folder) =>
      [folder.name, folder.ownerRole, folder.description, folder.department, folder.confidentiality]
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery)
    ),
    communications: folderScopedCommunications.filter((communication) =>
      [
        communication.kind,
        communication.subject,
        communication.preview,
        communication.reference ?? "",
        communication.participants.join(" "),
        communication.priority,
        describeFolder(communication.folderId)
      ]
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery)
    ),
    documents: folderScopedDocuments.filter((document) =>
      [document.title, document.reference, document.type, document.status, document.tags.join(" "), describeFolder(document.folderId)]
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery)
    )
  };
}

/** Union of hits from multiple substring searches — used for keyword-expanded / NL-assisted search. */
export function mergeSearchResults(...results: SearchResult[]): SearchResult {
  const folderMap = new Map<string, DepartmentFolder>();
  const commMap = new Map<string, Communication>();
  const docMap = new Map<string, DocumentRecord>();

  for (const r of results) {
    for (const f of r.folders) {
      folderMap.set(f.id, f);
    }

    for (const c of r.communications) {
      commMap.set(c.id, c);
    }

    for (const d of r.documents) {
      docMap.set(d.id, d);
    }
  }

  return {
    folders: [...folderMap.values()],
    communications: [...commMap.values()],
    documents: [...docMap.values()]
  };
}

export function isReferenceInput(value: unknown): value is ReferenceInput {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<ReferenceInput>;
  const allowedTypes: ReferenceInput["type"][] = ["LET", "MEM", "INV", "CON", "MIN"];

  return (
    typeof candidate.tenantCode === "string" &&
    candidate.tenantCode.length > 0 &&
    typeof candidate.projectCode === "string" &&
    candidate.projectCode.length > 0 &&
    typeof candidate.type === "string" &&
    allowedTypes.includes(candidate.type as ReferenceInput["type"]) &&
    typeof candidate.year === "number" &&
    Number.isInteger(candidate.year) &&
    typeof candidate.sequence === "number" &&
    Number.isInteger(candidate.sequence) &&
    candidate.sequence > 0 &&
    typeof candidate.version === "number" &&
    Number.isInteger(candidate.version) &&
    candidate.version > 0
  );
}

export function summarizeWorkspace(snapshot: WorkspaceSnapshot): string[] {
  const criticalThreads = snapshot.communications.filter((item) => item.priority === "Critical").length;
  const inReviewDocuments = snapshot.documents.filter((item) => item.status === "In Review").length;
  const activeProjects = snapshot.projects.filter((item) => item.status === "Active").length;

  return [
    `${activeProjects} active project workspace is ready for daily communication review.`,
    `${criticalThreads} critical thread needs owner action before the next client update.`,
    `${inReviewDocuments} document is waiting in the approval workflow.`
  ];
}
