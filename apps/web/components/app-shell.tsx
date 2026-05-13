"use client";

import {
  Archive,
  AlertTriangle,
  Ban,
  Bell,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Clock3,
  Download,
  FileSearch,
  FileText,
  FolderClosed,
  Inbox,
  KeyRound,
  Layers3,
  LogIn,
  Loader2,
  LockKeyhole,
  MessageSquareText,
  PanelLeft,
  Pencil,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UsersRound,
  Workflow,
  X
} from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent
} from "react";
import {
  generateReference,
  getAuditActionLabel,
  getAuditActorDisplay,
  getAuditEntryDetail,
  getNextWorkflowStatus,
  canWriteToFolder,
  getFolderPermissionForUser,
  getCommunicationsForProject,
  getDocumentsForProject,
  getFolderById,
  getFoldersForProject,
  getProjectsForTenant,
  getUserById,
  getUsersForTenant,
  getVisibleFoldersForUser,
  getVisibleWorkflowTasks,
  searchWorkspace,
  summarizeWorkspace
} from "@nexusref/domain";
import type {
  AuditLogEntry,
  Communication,
  CommunicationDraft,
  CommunicationDraftRequest,
  CommunicationKind,
  DepartmentFolder,
  DocumentRecord,
  ReferenceInput,
  SearchResult,
  WorkflowTask,
  WorkspaceSnapshot
} from "@nexusref/domain";

const modules = [
  { id: "inbox", label: "Unified Inbox", icon: Inbox },
  { id: "documents", label: "Document Vault", icon: Archive },
  { id: "workflow", label: "Approvals", icon: Workflow },
  { id: "ai", label: "AI Copilot", icon: Bot }
] as const;

type ModuleId = (typeof modules)[number]["id"];

type ReferencePreview = {
  reference: string;
  reserved: boolean;
  auditMode: string;
};

type WorkflowResponse = {
  tasks: WorkflowTask[];
};

type DraftResponse = {
  draft: CommunicationDraft;
};

function isInTypingField(active: Element | null, searchInput: HTMLInputElement | null): boolean {
  if (!active || active === searchInput) {
    return false;
  }

  if (active instanceof HTMLElement && active.isContentEditable) {
    return true;
  }

  const tag = active.tagName;

  if (tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }

  if (tag === "INPUT") {
    const input = active as HTMLInputElement;
    const type = input.type;

    if (
      type === "button" ||
      type === "submit" ||
      type === "reset" ||
      type === "checkbox" ||
      type === "radio" ||
      type === "file"
    ) {
      return false;
    }

    return true;
  }

  return false;
}

function CopyTextButton({
  ariaLabel,
  text,
  variant = "default"
}: {
  ariaLabel: string;
  text: string;
  variant?: "default" | "icon";
}) {
  const errorDescriptionId = useId();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const errorTimerRef = useRef<number | null>(null);
  const trimmed = text.trim();
  const disabled = !trimmed || trimmed === "NO-PROJECT-SELECTED";

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) {
        window.clearTimeout(copiedTimerRef.current);
      }

      if (errorTimerRef.current) {
        window.clearTimeout(errorTimerRef.current);
      }
    };
  }, []);

  const handleCopy = useCallback(async () => {
    if (disabled) {
      return;
    }

    setError(null);

    if (errorTimerRef.current) {
      window.clearTimeout(errorTimerRef.current);
      errorTimerRef.current = null;
    }

    if (copiedTimerRef.current) {
      window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = null;
    }

    const markCopied = () => {
      setCopied(true);
      copiedTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copiedTimerRef.current = null;
      }, 1800);
    };

    try {
      await navigator.clipboard.writeText(trimmed);
      markCopied();
      return;
    } catch {
      /* try fallback */
    }

    try {
      const textarea = document.createElement("textarea");
      textarea.value = trimmed;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      textarea.style.left = "-9999px";
      document.body.appendChild(textarea);
      textarea.select();
      textarea.setSelectionRange(0, trimmed.length);
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);

      if (ok) {
        markCopied();
        return;
      }
    } catch {
      /* surface error */
    }

    setCopied(false);
    const message = !window.isSecureContext
      ? "Copy needs HTTPS or localhost."
      : "Could not copy. Check permissions or select the text manually.";
    setError(message);
    errorTimerRef.current = window.setTimeout(() => {
      setError(null);
      errorTimerRef.current = null;
    }, 4200);
  }, [disabled, trimmed]);

  return (
    <span className="copy-text-btn-wrap">
      <button
        aria-describedby={error ? errorDescriptionId : undefined}
        aria-label={ariaLabel}
        className={`${variant === "icon" ? "copy-text-btn copy-text-btn--icon" : "copy-text-btn"}${error ? " copy-text-btn--error" : ""}`}
        disabled={disabled}
        onClick={() => void handleCopy()}
        type="button"
      >
        {copied ? <Check aria-hidden="true" size={variant === "icon" ? 14 : 16} /> : <Copy aria-hidden="true" size={variant === "icon" ? 14 : 16} />}
        {variant === "default" ? (copied ? "Copied" : "Copy") : null}
      </button>
      {error ? (
        <span className="copy-text-flyout" id={errorDescriptionId} role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}

export function AppShell({ initialSnapshot }: { initialSnapshot: WorkspaceSnapshot }) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [tenantId, setTenantId] = useState(initialSnapshot.tenants[0]?.id ?? "");
  const projects = useMemo(() => getProjectsForTenant(snapshot, tenantId), [snapshot, tenantId]);
  const tenantUsers = useMemo(() => getUsersForTenant(snapshot, tenantId), [snapshot, tenantId]);
  const [activeUserId, setActiveUserId] = useState(initialSnapshot.users[0]?.id ?? "");
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [folderId, setFolderId] = useState<string>("all");
  const [activeModule, setActiveModule] = useState<ModuleId>("inbox");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [searchRequestPending, setSearchRequestPending] = useState(false);
  const [searchAssistHint, setSearchAssistHint] = useState<string | null>(null);
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchResult>(() =>
    searchWorkspace(snapshot, { query: "", tenantId, projectId, userId: activeUserId })
  );
  const [workflowTasks, setWorkflowTasks] = useState<WorkflowTask[]>(() =>
    getVisibleWorkflowTasks(initialSnapshot, { projectId, userId: activeUserId })
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [auditEntries, setAuditEntries] = useState<AuditLogEntry[]>([]);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notificationAnchorRef = useRef<HTMLDivElement>(null);
  const [searchShortcutHint, setSearchShortcutHint] = useState("⌘K");
  const [authReadiness, setAuthReadiness] = useState<{
    entraConfigured: boolean;
    devInsecureAuth: boolean;
    oauthUiAvailable: boolean;
    microsoftGraphCapable: boolean;
  } | null>(null);

  const refreshWorkspace = useCallback(async () => {
    const response = await fetch("/api/workspace");

    if (!response.ok) {
      return;
    }

    const next = (await response.json()) as WorkspaceSnapshot;
    setSnapshot(next);
  }, []);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  useEffect(() => {
    let cancelled = false;

    void fetch("/api/health")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { auth?: { entraConfigured: boolean; devInsecureAuth: boolean; oauthUiAvailable: boolean; microsoftGraphCapable: boolean } } | null) => {
        if (!cancelled && data?.auth) {
          setAuthReadiness(data.auth);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (query === "") {
      setDebouncedQuery("");
      return;
    }

    const id = window.setTimeout(() => setDebouncedQuery(query), 280);
    return () => window.clearTimeout(id);
  }, [query]);

  useEffect(() => {
    if (!activeUserId) {
      return;
    }

    void fetch("/api/session", {
      body: JSON.stringify({ userId: activeUserId }),
      headers: {
        "Content-Type": "application/json"
      },
      method: "POST"
    });
  }, [activeUserId]);

  const refreshAudit = useCallback(async () => {
    if (!tenantId || !activeUserId) {
      setAuditEntries([]);
      return;
    }

    const response = await fetch(
      `/api/audit?tenantId=${encodeURIComponent(tenantId)}&userId=${encodeURIComponent(activeUserId)}&limit=12`
    );

    if (!response.ok) {
      return;
    }

    const payload = (await response.json()) as { entries: AuditLogEntry[] };
    setAuditEntries(payload.entries);
  }, [activeUserId, tenantId]);

  const refreshWorkspaceAndAudit = useCallback(async () => {
    await refreshWorkspace();
    await refreshAudit();
  }, [refreshAudit, refreshWorkspace]);

  useEffect(() => {
    void refreshAudit();
  }, [refreshAudit, snapshot]);

  useEffect(() => {
    setSearchShortcutHint(/Mac|iPhone|iPod|iPad/i.test(navigator.userAgent) ? "⌘K" : "Ctrl+K");
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const modK = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      const slash = event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey;

      if (!modK && !slash) {
        return;
      }

      if (isComposerOpen) {
        return;
      }

      if (isInTypingField(document.activeElement, searchInputRef.current)) {
        return;
      }

      event.preventDefault();
      const input = searchInputRef.current;

      if (input) {
        input.focus();
        input.select();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isComposerOpen]);

  useEffect(() => {
    function onEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") {
        return;
      }

      if (isComposerOpen) {
        event.preventDefault();
        setIsComposerOpen(false);
        return;
      }

      if (notificationsOpen) {
        event.preventDefault();
        setNotificationsOpen(false);
      }
    }

    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [isComposerOpen, notificationsOpen]);

  useEffect(() => {
    if (!notificationsOpen) {
      return;
    }

    function onPointerDown(event: PointerEvent) {
      const anchor = notificationAnchorRef.current;

      if (!anchor?.contains(event.target as Node)) {
        setNotificationsOpen(false);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [notificationsOpen]);

  const activeTenant = snapshot.tenants.find((tenant) => tenant.id === tenantId) ?? snapshot.tenants[0];
  const activeUser = getUserById(snapshot, activeUserId) ?? tenantUsers[0];
  const activeProject = projects.find((project) => project.id === projectId) ?? projects[0];
  const activeProjectId = activeProject?.id;
  const projectFolders = useMemo(
    () =>
      activeProjectId ? getVisibleFoldersForUser(snapshot, activeProjectId, activeUser?.id) : [],
    [activeProjectId, activeUser?.id, snapshot]
  );
  const writableDocumentFolders = useMemo(
    () =>
      projectFolders.filter((folder) =>
        canWriteToFolder(getFolderPermissionForUser(snapshot, activeUser?.id, folder.id))
      ),
    [activeUser?.id, projectFolders, snapshot]
  );
  const activeFolder = folderId === "all" ? undefined : getFolderById(snapshot, folderId);
  const activeFolderPermission = activeFolder ? getFolderPermissionForUser(snapshot, activeUser?.id, activeFolder.id) : undefined;
  const initialReference =
    activeTenant && activeProject
      ? generateReference(buildReferenceRequest(activeTenant.code, activeProject.code))
      : "NO-PROJECT-SELECTED";
  const [referencePreview, setReferencePreview] = useState<ReferencePreview>({
    reference: initialReference,
    reserved: false,
    auditMode: "preview"
  });

  useEffect(() => {
    const controller = new AbortController();
    setSearchRequestPending(true);

    const body = JSON.stringify({
      query: debouncedQuery,
      tenantId,
      projectId: activeProject?.id,
      folderId: folderId === "all" ? undefined : folderId,
      userId: activeUser?.id,
      assist: true
    });

    fetch("/api/ai/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body,
      signal: controller.signal
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Search request failed");
        }

        return response.json() as Promise<
          SearchResult & {
            searchQueries?: string[];
            mode?: string;
            assistEnabled?: boolean;
          }
        >;
      })
      .then((payload) => {
        const { searchQueries, mode, assistEnabled, ...rest } = payload;

        setSearchResult(rest);

        const q = debouncedQuery.trim();

        if (!q || !assistEnabled) {
          setSearchAssistHint(null);
        } else if (Array.isArray(searchQueries) && searchQueries.length > 1) {
          const label = mode === "openai" ? "AI-assisted search terms" : "Expanded search terms";
          setSearchAssistHint(`${label}: ${searchQueries.slice(0, 6).join(" · ")}`);
        } else {
          setSearchAssistHint(mode === "openai" ? "AI-assisted search" : null);
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        setSearchAssistHint(null);
        setSearchResult(
          searchWorkspace(snapshot, {
            query: debouncedQuery,
            tenantId,
            projectId: activeProject?.id,
            folderId: folderId === "all" ? undefined : folderId,
            userId: activeUser?.id
          })
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSearchRequestPending(false);
        }
      });

    return () => controller.abort();
  }, [activeProject, activeUser, debouncedQuery, folderId, snapshot, tenantId]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();

    if (activeProject) {
      params.set("projectId", activeProject.id);
    }

    if (folderId !== "all") {
      params.set("folderId", folderId);
    }

    if (activeUser) {
      params.set("userId", activeUser.id);
    }

    fetch(`/api/workflows?${params.toString()}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Workflow request failed");
        }

        return response.json() as Promise<WorkflowResponse>;
      })
      .then((data) => setWorkflowTasks(data.tasks))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        setWorkflowTasks(
          getVisibleWorkflowTasks(snapshot, {
            projectId: activeProject?.id,
            folderId: folderId === "all" ? undefined : folderId,
            userId: activeUser?.id
          })
        );
      });

    return () => controller.abort();
  }, [activeProject, activeUser, folderId, snapshot]);

  useEffect(() => {
    if (folderId === "all") {
      return;
    }

    const canSeeSelectedFolder = projectFolders.some((folder) => folder.id === folderId);

    if (!canSeeSelectedFolder) {
      setFolderId("all");
    }
  }, [folderId, projectFolders]);

  useEffect(() => {
    if (!activeTenant || !activeProject) {
      setReferencePreview({ reference: "NO-PROJECT-SELECTED", reserved: false, auditMode: "preview" });
      return;
    }

    const controller = new AbortController();
    const payload = buildReferenceRequest(activeTenant.code, activeProject.code);

    fetch("/api/references", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Reference preview request failed");
        }

        return response.json() as Promise<ReferencePreview>;
      })
      .then(setReferencePreview)
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        setReferencePreview({
          reference: generateReference(payload),
          reserved: false,
          auditMode: "local-fallback"
        });
      });

    return () => controller.abort();
  }, [activeProject, activeTenant]);

  const communications = searchResult.communications;
  const documents = searchResult.documents;
  const workflowTasksForView = useMemo(() => {
    const trimmed = debouncedQuery.trim();

    if (!trimmed) {
      return workflowTasks;
    }

    const allowedDocIds = new Set(documents.map((item) => item.id));

    return workflowTasks.filter((task) => allowedDocIds.has(task.documentId));
  }, [documents, debouncedQuery, workflowTasks]);
  const workspaceSummary = summarizeWorkspace(snapshot);
  const criticalNotifications = useMemo(
    () =>
      snapshot.communications.filter(
        (item) => item.tenantId === tenantId && item.priority === "Critical"
      ),
    [snapshot.communications, tenantId]
  );

  const repositoryBrief = debouncedQuery
    ? `${communications.length} matching communication thread${communications.length === 1 ? "" : "s"}, ${documents.length} matching document${documents.length === 1 ? "" : "s"}, and ${workflowTasksForView.length} approval task${workflowTasksForView.length === 1 ? "" : "s"} linked to those documents.`
    : activeFolder
      ? `${activeUser?.name ?? "Selected user"} has ${activeFolderPermission?.access ?? "no"} access to ${activeFolder.name}.`
      : `${activeUser?.name ?? "Selected user"} can access ${projectFolders.length} folder${projectFolders.length === 1 ? "" : "s"} and ${workflowTasks.length} workflow task${workflowTasks.length === 1 ? "" : "s"}.`;
  const searchPendingUi = query !== debouncedQuery || searchRequestPending;

  return (
    <main className={sidebarCollapsed ? "app-shell sidebar-collapsed" : "app-shell"}>
      <aside className="sidebar" aria-label="Workspace navigation">
        <div className="brand">
          <div className="brand-mark">
            <Layers3 size={22} aria-hidden="true" />
          </div>
          <div>
            <strong>NexusRef</strong>
            <span>AI communication OS</span>
          </div>
        </div>

        <section className="sidebar-section">
          <div className="section-label">Business</div>
          <div className="tenant-list">
            {snapshot.tenants.map((tenant) => (
              <button
                className={tenant.id === tenantId ? "tenant-button active" : "tenant-button"}
                key={tenant.id}
                onClick={() => {
                  setTenantId(tenant.id);
                  const firstProject = getProjectsForTenant(snapshot, tenant.id)[0];
                  const firstUser = getUsersForTenant(snapshot, tenant.id)[0];
                  setActiveUserId(firstUser?.id ?? "");
                  setProjectId(firstProject?.id ?? "");
                  setFolderId("all");
                }}
                type="button"
              >
                <Building2 size={17} aria-hidden="true" />
                <span>{tenant.name}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="sidebar-section">
          <div className="section-label">Acting user</div>
          <label className="user-select">
            <KeyRound size={16} aria-hidden="true" />
            <select
              onChange={(event) => {
                setActiveUserId(event.target.value);
                setFolderId("all");
              }}
              value={activeUser?.id ?? ""}
            >
              {tenantUsers.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name} - {user.role}
                </option>
              ))}
            </select>
          </label>
        </section>

        <section className="sidebar-section">
          <div className="section-label">Projects</div>
          <div className="project-list">
            {projects.map((project) => (
              <button
                className={project.id === projectId ? "project-button active" : "project-button"}
                key={project.id}
                onClick={() => {
                  setProjectId(project.id);
                  setFolderId("all");
                }}
                type="button"
              >
                <span>{project.code}</span>
                <strong>{project.name}</strong>
                <small>{project.status}</small>
              </button>
            ))}
          </div>
        </section>

        <section className="sidebar-section">
          <div className="section-label">Department folders</div>
          <div className="folder-list compact">
            <button
              className={folderId === "all" ? "folder-button active" : "folder-button"}
              onClick={() => setFolderId("all")}
              type="button"
            >
              <FolderClosed size={16} aria-hidden="true" />
              <span>All Departments</span>
            </button>
            {projectFolders.map((folder) => (
              <button
                className={folder.id === folderId ? "folder-button active" : "folder-button"}
                key={folder.id}
                onClick={() => setFolderId(folder.id)}
                type="button"
              >
                <FolderClosed size={16} aria-hidden="true" />
                <span>{folder.name}</span>
                <small>{getFolderPermissionForUser(snapshot, activeUser?.id, folder.id)?.access ?? "Read"}</small>
              </button>
            ))}
          </div>
        </section>

        <section className="audit-trail" aria-label="Audit trail">
          <div className="section-label audit-trail-heading">
            <ScrollText size={14} aria-hidden="true" />
            Recent audit
          </div>
          <ul className="audit-list">
            {auditEntries.length === 0 ? (
              <li className="audit-empty">No recorded events yet for this business.</li>
            ) : (
              auditEntries.map((entry) => {
                const detail = getAuditEntryDetail(entry);
                const actor = getAuditActorDisplay(snapshot, entry.userId);

                return (
                  <li className="audit-item" key={entry.id}>
                    <span className="audit-action">{getAuditActionLabel(entry.action)}</span>
                    {detail ? <span className="audit-detail">{detail}</span> : null}
                    <div className="audit-meta">
                      <span className="audit-actor">By {actor}</span>
                      <span aria-hidden="true" className="audit-meta-sep">
                        ·
                      </span>
                      <span className="audit-time">{new Date(entry.createdAt).toLocaleString()}</span>
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </section>

        <section className="security-strip" aria-label="Security posture">
          <ShieldCheck size={18} aria-hidden="true" />
          <span>Tenant-isolated workspace with audit-ready references</span>
        </section>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="title-block">
            <button
              aria-expanded={!sidebarCollapsed}
              aria-label={sidebarCollapsed ? "Show navigation" : "Hide navigation"}
              className="icon-button"
              onClick={() => setSidebarCollapsed((value) => !value)}
              type="button"
            >
              <PanelLeft size={19} aria-hidden="true" />
            </button>
            <div>
              <span>{activeTenant?.code}</span>
              <h1>{activeProject?.name ?? "Select a project"}</h1>
            </div>
          </div>
          <label className={`search-box${searchPendingUi ? " search-box--pending" : ""}`}>
            {searchPendingUi ? (
              <Loader2 aria-hidden="true" className="search-pending-icon" size={18} />
            ) : (
              <Search aria-hidden="true" size={18} />
            )}
            <input
              aria-busy={searchPendingUi}
              aria-label={`Search communications, references, and documents. Shortcuts ${searchShortcutHint} or /. Press Escape to clear.`}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();

                  if (query) {
                    setQuery("");
                  } else {
                    event.currentTarget.blur();
                  }
                }
              }}
              placeholder="Search communications, references, documents"
              ref={searchInputRef}
              type="search"
              value={query}
            />
            <span aria-hidden="true" className="search-shortcuts">
              <kbd className="search-shortcut-kbd">{searchShortcutHint}</kbd>
              <kbd className="search-shortcut-kbd">/</kbd>
            </span>
            {searchAssistHint ? (
              <span className="search-assist-hint" role="status">
                {searchAssistHint}
              </span>
            ) : null}
          </label>
          <div className="topbar-actions">
            <div className="notification-anchor" ref={notificationAnchorRef}>
              <button
                aria-expanded={notificationsOpen}
                aria-haspopup="dialog"
                aria-label="Notifications"
                className="icon-button"
                onClick={() => setNotificationsOpen((value) => !value)}
                type="button"
              >
                <Bell size={19} aria-hidden="true" />
                {criticalNotifications.length > 0 ? (
                  <span className="notification-badge">{criticalNotifications.length}</span>
                ) : null}
              </button>
              {notificationsOpen ? (
                <div className="notification-panel" role="dialog" aria-label="Critical notifications">
                  <h4>Critical threads</h4>
                  {criticalNotifications.length === 0 ? (
                    <p className="muted-inline">No critical items for this business.</p>
                  ) : (
                    criticalNotifications.map((item) => (
                      <button
                        aria-label={`Open in inbox: ${item.subject}`}
                        className="notification-item"
                        key={item.id}
                        onClick={() => {
                          setNotificationsOpen(false);
                          setActiveModule("inbox");
                          setQuery(item.subject.trim() || item.reference || "");
                          window.requestAnimationFrame(() => searchInputRef.current?.focus());
                        }}
                        type="button"
                      >
                        <strong>{item.subject}</strong>
                        <span>{item.preview}</span>
                      </button>
                    ))
                  )}
                </div>
              ) : null}
            </div>
            {authReadiness?.oauthUiAvailable ? (
              authReadiness.entraConfigured ? (
                <Link className="secondary-action" href="/api/auth/signin/microsoft-entra-id" prefetch={false}>
                  <LogIn size={17} aria-hidden="true" />
                  Microsoft Login
                </Link>
              ) : (
                <Link className="secondary-action" href="/api/auth/signin/dev-insecure" prefetch={false}>
                  <LogIn size={17} aria-hidden="true" />
                  Dev sign-in
                </Link>
              )
            ) : (
              <span className="topbar-auth-stub" title="Add AZURE_AD_CLIENT_ID and AZURE_AD_CLIENT_SECRET, or set AUTH_DEV_INSECURE=true for local dev.">
                SSO when Entra is ready
              </span>
            )}
            <button className="primary-action" onClick={() => setIsComposerOpen(true)} type="button">
              <Send size={17} aria-hidden="true" />
              Compose
            </button>
          </div>
        </header>

        <section className="reference-band" aria-label="Generated reference">
          <div>
            <span>Next formal letter reference</span>
            <div className="reference-band-value-row">
              <strong>{referencePreview.reference}</strong>
              <CopyTextButton ariaLabel="Copy next formal letter reference" text={referencePreview.reference} />
            </div>
          </div>
          <div>
            <span>Repository intelligence</span>
            <strong>{repositoryBrief}</strong>
          </div>
          <div>
            <span>Access context</span>
            <strong>{activeUser?.role ?? "No user"} / {referencePreview.auditMode}</strong>
          </div>
        </section>

        <section className="department-strip" aria-label="Department folders">
          <button
            className={folderId === "all" ? "department-tile active" : "department-tile"}
            onClick={() => setFolderId("all")}
            type="button"
          >
            <FolderClosed size={18} aria-hidden="true" />
            <span>All Departments</span>
            <strong>{projectFolders.length} folders</strong>
          </button>
          {projectFolders.map((folder) => {
            const folderDocumentCount = snapshot.documents.filter((document) => document.folderId === folder.id).length;
            const folderThreadCount = snapshot.communications.filter(
              (communication) => communication.folderId === folder.id
            ).length;

            return (
              <button
                className={folder.id === folderId ? "department-tile active" : "department-tile"}
                key={folder.id}
                onClick={() => setFolderId(folder.id)}
                type="button"
              >
                <UsersRound size={18} aria-hidden="true" />
                <span>{folder.name}</span>
                <strong>
                  {getFolderPermissionForUser(snapshot, activeUser?.id, folder.id)?.access ?? "Read"} / {folderDocumentCount} docs / {folderThreadCount} threads
                </strong>
              </button>
            );
          })}
        </section>

        <nav className="module-tabs" aria-label="Product modules">
          {modules.map((module) => {
            const Icon = module.icon;
            return (
              <button
                className={module.id === activeModule ? "module-tab active" : "module-tab"}
                key={module.id}
                onClick={() => setActiveModule(module.id)}
                type="button"
              >
                <Icon size={17} aria-hidden="true" />
                {module.label}
              </button>
            );
          })}
        </nav>

        <div className="content-grid">
          <section className="primary-panel">
            {activeModule === "inbox" ? (
              <InboxView
                communications={communications}
                folders={projectFolders}
                microsoftGraphConfigured={authReadiness?.microsoftGraphCapable ?? false}
                onInboxDirty={() => void refreshWorkspaceAndAudit()}
                onThreadSearch={(item) => {
                  setQuery(item.subject.trim() || item.reference || "");
                  window.requestAnimationFrame(() => searchInputRef.current?.focus());
                }}
                projectId={activeProject?.id ?? ""}
                tenantId={tenantId}
                userId={activeUser?.id ?? ""}
                workspaceQuery={debouncedQuery}
                writableFolders={writableDocumentFolders}
              />
            ) : null}
            {activeModule === "documents" ? (
              <DocumentsView
                documents={documents}
                folders={projectFolders}
                onDocumentSearch={(doc) => {
                  setQuery(doc.title.trim() || doc.reference || "");
                  window.requestAnimationFrame(() => searchInputRef.current?.focus());
                }}
                onDocumentsDirty={() => void refreshWorkspaceAndAudit()}
                projectId={activeProject?.id ?? ""}
                snapshot={snapshot}
                tenantId={tenantId}
                userId={activeUser?.id ?? ""}
                workspaceQuery={debouncedQuery}
                writableFolders={writableDocumentFolders}
              />
            ) : null}
            {activeModule === "workflow" ? (
              <WorkflowView
                baseTaskCount={workflowTasks.length}
                documents={documents}
                folders={projectFolders}
                onWorkflowSearch={(task, linkedDocument) => {
                  const q =
                    linkedDocument?.reference?.trim() ||
                    linkedDocument?.title?.trim() ||
                    task.title.trim() ||
                    "";
                  setQuery(q);
                  window.requestAnimationFrame(() => searchInputRef.current?.focus());
                }}
                onWorkflowsDirty={() => void refreshWorkspaceAndAudit()}
                tasks={workflowTasksForView}
                userId={activeUser?.id ?? ""}
                workspaceQuery={debouncedQuery}
              />
            ) : null}
            {activeModule === "ai" ? (
              <AiView
                onDraftLetter={() => {
                  setActiveModule("inbox");
                  setIsComposerOpen(true);
                }}
                projectId={activeProject?.id ?? ""}
                snapshot={snapshot}
                tenantId={tenantId}
                userId={activeUser?.id ?? ""}
              />
            ) : null}
          </section>

          <aside className="insight-panel" aria-label="AI insights">
            <div className="panel-heading">
              <Sparkles size={18} aria-hidden="true" />
              <h2>AI workspace brief</h2>
            </div>
            <ul className="insight-list">
              {[...workspaceSummary.slice(0, 2)].map((summary) => (
                <li key={summary}>{summary}</li>
              ))}
              <li>
                {activeUser?.name ?? "Selected user"} can access {projectFolders.length} department folder
                {projectFolders.length === 1 ? "" : "s"} for {activeProject?.name ?? "this project"}.
              </li>
              <li>
                {workflowTasksForView.filter((task) => task.risk === "High").length} high-risk approval task
                {workflowTasksForView.filter((task) => task.risk === "High").length === 1 ? "" : "s"}{" "}
                {debouncedQuery.trim() ? "in your current search." : "visible in this access context."}
              </li>
            </ul>
            <div className="secure-note">
              <LockKeyhole size={18} aria-hidden="true" />
              <p>
                AI uses your workspace snapshot only. Optional OpenAI key upgrades answers—no Microsoft Entra ID
                required for copilot features. Human approval still applies before external send.
              </p>
            </div>
          </aside>
        </div>
        {isComposerOpen ? (
          <ComposerPanel
            activeFolderId={folderId}
            folders={projectFolders}
            onClose={() => setIsComposerOpen(false)}
            onDraftSaved={() => void refreshWorkspaceAndAudit()}
            projectId={activeProject?.id ?? ""}
            snapshot={snapshot}
            tenantId={activeTenant?.id ?? ""}
            userId={activeUser?.id ?? ""}
          />
        ) : null}
      </section>
    </main>
  );
}

function buildReferenceRequest(tenantCode: string, projectCode: string): ReferenceInput {
  const year = new Date().getFullYear();

  return {
    tenantCode,
    projectCode,
    type: "LET",
    year,
    sequence: 1,
    version: 1
  };
}

function ComposerPanel({
  activeFolderId,
  folders,
  onClose,
  onDraftSaved,
  projectId,
  snapshot,
  tenantId,
  userId
}: {
  activeFolderId: string;
  folders: DepartmentFolder[];
  onClose: () => void;
  onDraftSaved?: () => void;
  projectId: string;
  snapshot: WorkspaceSnapshot;
  tenantId: string;
  userId: string;
}) {
  const writableFolders = folders.filter((folder) =>
    canWriteToFolder(getFolderPermissionForUser(snapshot, userId, folder.id))
  );
  const initialFolderId =
    activeFolderId !== "all" && writableFolders.some((folder) => folder.id === activeFolderId)
      ? activeFolderId
      : writableFolders[0]?.id ?? "";
  const [draftFolderId, setDraftFolderId] = useState(initialFolderId);
  const [kind, setKind] = useState<CommunicationDraftRequest["kind"]>("Letter");
  const [subject, setSubject] = useState("Client update on milestone readiness");
  const [audience, setAudience] = useState("Client PMO, Contracts Desk");
  const [context, setContext] = useState(
    "Summarize the current department position, reference the latest records, and request confirmation of next actions."
  );
  const [draft, setDraft] = useState<CommunicationDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  async function generateDraft() {
    setIsGenerating(true);
    setError(null);

    const payload: CommunicationDraftRequest = {
      tenantId,
      projectId,
      folderId: draftFolderId,
      userId,
      kind,
      subject,
      audience,
      context
    };

    try {
      const response = await fetch("/api/drafts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });
      const data = (await response.json()) as Partial<DraftResponse> & { error?: string };

      if (!response.ok || !data.draft) {
        throw new Error(data.error ?? "Draft generation failed.");
      }

      setDraft(data.draft);
      onDraftSaved?.();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Draft generation failed.");
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <section className="composer-panel" aria-label="Compose communication">
      <div className="composer-header">
        <div>
          <span>Department-aware compose</span>
          <h2>Draft formal communication</h2>
        </div>
        <button className="icon-button" onClick={onClose} type="button" aria-label="Close composer">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {writableFolders.length === 0 ? (
        <div className="composer-empty">
          <LockKeyhole size={18} aria-hidden="true" />
          <p>The selected user only has read access. Switch to a user with Write, Approve, or Admin access to compose.</p>
        </div>
      ) : (
        <>
          <div className="composer-grid">
            <label>
              Folder
              <select onChange={(event) => setDraftFolderId(event.target.value)} value={draftFolderId}>
                {writableFolders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.name} / {getFolderPermissionForUser(snapshot, userId, folder.id)?.access}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Type
              <select onChange={(event) => setKind(event.target.value as CommunicationDraftRequest["kind"])} value={kind}>
                <option value="Letter">Formal Letter</option>
                <option value="Email">Email</option>
                <option value="Memo">Memo</option>
              </select>
            </label>
          </div>
          <label className="composer-field">
            Subject
            <input onChange={(event) => setSubject(event.target.value)} value={subject} />
          </label>
          <label className="composer-field">
            Audience
            <input onChange={(event) => setAudience(event.target.value)} value={audience} />
          </label>
          <label className="composer-field">
            Context
            <textarea onChange={(event) => setContext(event.target.value)} value={context} />
          </label>
          <button className="primary-action composer-action" disabled={isGenerating} onClick={generateDraft} type="button">
            <Sparkles size={17} aria-hidden="true" />
            {isGenerating ? "Generating" : "Generate draft"}
          </button>
          <p className="muted-inline">
            With <code className="ai-code">OPENAI_API_KEY</code> set, the server can refine letter body paragraphs after the template is built—no Microsoft login required.
          </p>
          {error ? <p className="composer-error">{error}</p> : null}
          {draft ? (
            <article className="draft-preview">
              <div className="row-kicker row-kicker-with-copy draft-preview-kicker">
                <span className="row-kicker-text">
                  {draft.folderName} / {draft.reference}
                </span>
                <CopyTextButton ariaLabel={`Copy draft reference ${draft.reference}`} text={draft.reference} variant="icon" />
              </div>
              <h3>{draft.subject}</h3>
              <div className="draft-body">
                {draft.body.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
              <div className="draft-sources">
                {draft.sourceSummary.map((source) => (
                  <span key={source}>{source}</span>
                ))}
              </div>
            </article>
          ) : null}
        </>
      )}
    </section>
  );
}

function InboxView({
  communications,
  folders,
  microsoftGraphConfigured,
  onInboxDirty,
  onThreadSearch,
  projectId,
  tenantId,
  userId,
  workspaceQuery,
  writableFolders
}: {
  communications: ReturnType<typeof getCommunicationsForProject>;
  folders: ReturnType<typeof getFoldersForProject>;
  microsoftGraphConfigured: boolean;
  onInboxDirty: () => void;
  onThreadSearch: (item: Communication) => void;
  projectId: string;
  tenantId: string;
  userId: string;
  workspaceQuery: string;
  writableFolders: DepartmentFolder[];
}) {
  const [kind, setKind] = useState<CommunicationKind>("Email");
  const [folderId, setFolderId] = useState(writableFolders[0]?.id ?? "");
  const [subject, setSubject] = useState("");
  const [preview, setPreview] = useState("");
  const [participants, setParticipants] = useState("");
  const [priority, setPriority] = useState<"Normal" | "High" | "Critical">("Normal");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [outlookImporting, setOutlookImporting] = useState(false);
  const [outlookResult, setOutlookResult] = useState<{ kind: "ok" | "err"; message: string } | null>(null);
  const [threadSummaries, setThreadSummaries] = useState<Record<string, string>>({});
  const [summaryBusyId, setSummaryBusyId] = useState<string | null>(null);
  const [sendTo, setSendTo] = useState("");
  const [sendCc, setSendCc] = useState("");
  const [sendSubject, setSendSubject] = useState("");
  const [sendBody, setSendBody] = useState("");
  const [outlookSending, setOutlookSending] = useState(false);
  const [sendResult, setSendResult] = useState<{ kind: "ok" | "err"; message: string } | null>(null);
  const [deltaMailboxFolder, setDeltaMailboxFolder] = useState<"inbox" | "sentitems">("inbox");
  const [deltaSyncing, setDeltaSyncing] = useState(false);
  const [deltaSyncResult, setDeltaSyncResult] = useState<{ kind: "ok" | "err"; message: string } | null>(null);
  const emptyThreadsMessage = workspaceQuery.trim()
    ? "No threads match your search. Clear the search box or try another department."
    : "No inbox threads in this project for your current view. Create one above when you have write access.";

  useEffect(() => {
    if (writableFolders.length === 0) {
      return;
    }

    if (!writableFolders.some((folder) => folder.id === folderId)) {
      setFolderId(writableFolders[0].id);
    }
  }, [folderId, writableFolders]);

  async function submitThread(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!userId || !projectId || !tenantId || !folderId) {
      setFormError("Select a business, project, and folder with write access.");
      return;
    }

    setSubmitting(true);
    setFormError(null);

    const participantList = participants
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    try {
      const response = await fetch("/api/communications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          tenantId,
          projectId,
          folderId,
          userId,
          kind,
          subject,
          preview,
          participants: participantList.length > 0 ? participantList : undefined,
          priority
        })
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not create thread.");
      }

      onInboxDirty();
      setSubject("");
      setPreview("");
      setParticipants("");
      setPriority("Normal");
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Could not create thread.");
    } finally {
      setSubmitting(false);
    }
  }

  async function importFromOutlook() {
    if (!userId || !projectId || !tenantId || !folderId) {
      setOutlookResult({ kind: "err", message: "Select a business, project, and folder with write access." });
      return;
    }

    setOutlookImporting(true);
    setOutlookResult(null);

    try {
      const response = await fetch("/api/outlook/import", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          tenantId,
          projectId,
          folderId,
          userId,
          top: 10
        })
      });
      const data = (await response.json()) as {
        error?: string;
        imported?: number;
        skippedDuplicates?: number;
        skippedFailures?: number;
      };

      if (!response.ok) {
        throw new Error(data.error ?? "Outlook import failed.");
      }

      onInboxDirty();

      const parts = [`Imported ${data.imported ?? 0} recent inbox message(s).`];

      if ((data.skippedDuplicates ?? 0) > 0) {
        parts.push(`${data.skippedDuplicates} already in this workspace (deduped).`);
      }

      if ((data.skippedFailures ?? 0) > 0) {
        parts.push(`${data.skippedFailures} could not import.`);
      }

      setOutlookResult({ kind: "ok", message: parts.join(" ") });
    } catch (caught) {
      setOutlookResult({
        kind: "err",
        message: caught instanceof Error ? caught.message : "Outlook import failed."
      });
    } finally {
      setOutlookImporting(false);
    }
  }

  async function syncDeltaFromOutlook() {
    if (!userId || !projectId || !tenantId || !folderId) {
      setDeltaSyncResult({
        kind: "err",
        message: "Select a business, project, and folder with write access."
      });
      return;
    }

    setDeltaSyncing(true);
    setDeltaSyncResult(null);

    try {
      const response = await fetch("/api/outlook/sync-delta", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          tenantId,
          projectId,
          folderId,
          userId,
          mailboxFolder: deltaMailboxFolder
        })
      });
      const data = (await response.json()) as {
        error?: string;
        imported?: number;
        skippedDuplicates?: number;
        skippedFailures?: number;
        pagesFetched?: number;
      };

      if (!response.ok) {
        throw new Error(data.error ?? "Delta sync failed.");
      }

      onInboxDirty();

      const mailboxLabel =
        deltaMailboxFolder === "sentitems" ? "Sent Items" : "Inbox";

      const chunks = [`Delta sync (${mailboxLabel}): imported ${data.imported ?? 0} new message(s).`];

      if ((data.skippedDuplicates ?? 0) > 0) {
        chunks.push(`${data.skippedDuplicates} already tracked.`);
      }

      if ((data.skippedFailures ?? 0) > 0) {
        chunks.push(`${data.skippedFailures} skipped after errors.`);
      }

      if (typeof data.pagesFetched === "number") {
        chunks.push(`Graph pages fetched: ${data.pagesFetched}.`);
      }

      setDeltaSyncResult({ kind: "ok", message: chunks.join(" ") });
    } catch (caught) {
      setDeltaSyncResult({
        kind: "err",
        message: caught instanceof Error ? caught.message : "Delta sync failed."
      });
    } finally {
      setDeltaSyncing(false);
    }
  }

  async function summarizeThread(item: Communication) {
    if (!userId || !projectId || !tenantId) {
      return;
    }

    setSummaryBusyId(item.id);

    try {
      const response = await fetch("/api/ai/summarize-thread", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          communicationId: item.id,
          tenantId,
          projectId,
          userId
        })
      });
      const data = (await response.json()) as { summary?: string; error?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Could not summarize thread.");
      }

      setThreadSummaries((previous) => ({ ...previous, [item.id]: data.summary ?? "" }));
    } catch (caught) {
      setThreadSummaries((previous) => ({
        ...previous,
        [item.id]: caught instanceof Error ? caught.message : "Summary failed."
      }));
    } finally {
      setSummaryBusyId(null);
    }
  }

  async function sendViaOutlook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!userId || !projectId || !tenantId || !folderId) {
      setSendResult({ kind: "err", message: "Select a business, project, and folder with write access." });
      return;
    }

    const toParsed = Array.from(new Set(sendTo.split(/[,;\n]+/).map((part) => part.trim()).filter(Boolean)));

    if (toParsed.length === 0) {
      setSendResult({ kind: "err", message: "Enter at least one Outlook or Microsoft 365 recipient address." });
      return;
    }

    setOutlookSending(true);
    setSendResult(null);

    try {
      const ccParsed = Array.from(new Set(sendCc.split(/[,;\n]+/).map((part) => part.trim()).filter(Boolean)));

      const response = await fetch("/api/outlook/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          tenantId,
          projectId,
          folderId,
          userId,
          to: toParsed,
          ...(ccParsed.length > 0 ? { cc: ccParsed } : {}),
          subject: sendSubject.trim(),
          body: sendBody,
          priority: "Normal"
        })
      });
      const data = (await response.json()) as { error?: string; communication?: { reference?: string } };

      if (!response.ok) {
        throw new Error(data.error ?? "Send failed.");
      }

      onInboxDirty();

      const refLabel = data.communication?.reference;

      setSendResult({
        kind: "ok",
        message: refLabel
          ? `Sent via your Outlook mailbox and exported here (${refLabel}).`
          : "Sent via your Outlook mailbox and exported to this folder."
      });
      setSendTo("");
      setSendCc("");
      setSendSubject("");
      setSendBody("");
    } catch (caught) {
      setSendResult({
        kind: "err",
        message: caught instanceof Error ? caught.message : "Send failed."
      });
    } finally {
      setOutlookSending(false);
    }
  }

  return (
    <div className="panel-stack">
      <div className="panel-heading">
        <MessageSquareText size={18} aria-hidden="true" />
        <h2>Unified communication queue</h2>
      </div>

      {writableFolders.length > 0 ? (
        <>
          <form className="inbox-new-thread" onSubmit={(event) => void submitThread(event)}>
          <div className="inbox-new-thread-heading">
            <Plus size={17} aria-hidden="true" />
            <span>New thread</span>
          </div>
          <div className="inbox-new-thread-grid">
            <label>
              Folder
              <select onChange={(event) => setFolderId(event.target.value)} value={folderId}>
                {writableFolders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Kind
              <select
                onChange={(event) => setKind(event.target.value as CommunicationKind)}
                value={kind}
              >
                <option value="Email">Email</option>
                <option value="Letter">Letter</option>
                <option value="Chat">Chat</option>
                <option value="Meeting">Meeting</option>
              </select>
            </label>
            <label>
              Priority
              <select
                onChange={(event) =>
                  setPriority(event.target.value as "Normal" | "High" | "Critical")
                }
                value={priority}
              >
                <option value="Normal">Normal</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </label>
          </div>
          <label className="inbox-new-thread-field">
            Subject
            <input onChange={(event) => setSubject(event.target.value)} required value={subject} />
          </label>
          <label className="inbox-new-thread-field">
            Preview / summary
            <textarea onChange={(event) => setPreview(event.target.value)} required rows={3} value={preview} />
          </label>
          <label className="inbox-new-thread-field">
            Participants (optional)
            <input
              onChange={(event) => setParticipants(event.target.value)}
              placeholder="Comma-separated names"
              value={participants}
            />
          </label>
          <button className="primary-action inbox-new-thread-submit" disabled={submitting || outlookImporting || outlookSending || deltaSyncing} type="submit">
            {submitting ? "Creating" : "Create thread"}
          </button>
          {formError ? <p className="composer-error">{formError}</p> : null}
        </form>
        {microsoftGraphConfigured ? (
          <>
            <div className="inbox-outlook-import">
              <div className="inbox-outlook-import-rows">
                <button
                  className="secondary-action"
                  disabled={outlookImporting || submitting || outlookSending || deltaSyncing}
                  onClick={() => void importFromOutlook()}
                  type="button"
                >
                  <Download size={17} aria-hidden="true" />
                  {outlookImporting ? "Importing…" : "Import latest inbox"}
                </button>
                <div className="inbox-outlook-delta">
                  <label className="inbox-outlook-delta-field">
                    <span>Incremental sync mailbox</span>
                    <select
                      className="inbox-outlook-delta-select"
                      onChange={(event) =>
                        setDeltaMailboxFolder(event.target.value as "inbox" | "sentitems")
                      }
                      value={deltaMailboxFolder}
                    >
                      <option value="inbox">Inbox (new arrivals)</option>
                      <option value="sentitems">Sent Items</option>
                    </select>
                  </label>
                  <button
                    className="secondary-action"
                    disabled={deltaSyncing || outlookImporting || submitting || outlookSending}
                    onClick={() => void syncDeltaFromOutlook()}
                    type="button"
                  >
                    <RefreshCw size={17} aria-hidden="true" />
                    {deltaSyncing ? "Syncing…" : "Delta sync (auto-dedupe)"}
                  </button>
                </div>
              </div>
              <p className="muted-inline">
                <strong>Snapshot import:</strong> last few inbox rows.{" "}
                <strong>Delta sync:</strong> uses Microsoft Graph change tracking plus NexusRef dedupe in Postgres — run again anytime (VP/CEO sent mail → pick Sent Items). Requires Postgres and Microsoft Login + Mail.Read.
              </p>
              {outlookResult ? (
                <p className={outlookResult.kind === "err" ? "composer-error" : "muted-inline"} role={outlookResult.kind === "ok" ? "status" : undefined}>
                  {outlookResult.message}
                </p>
              ) : null}
              {deltaSyncResult ? (
                <p className={deltaSyncResult.kind === "err" ? "composer-error" : "muted-inline"} role={deltaSyncResult.kind === "ok" ? "status" : undefined}>
                  {deltaSyncResult.message}
                </p>
              ) : null}
            </div>
            <form className="inbox-outlook-send" onSubmit={(event) => void sendViaOutlook(event)}>
              <div className="inbox-new-thread-heading">
                <Send size={17} aria-hidden="true" />
                <span>Send to Outlook / Microsoft 365 · export to this folder</span>
              </div>
              <p className="muted-inline">
                Sends through your signed-in mailbox (delegated Mail.Send). Recipients appear in Outlook; NexusRef saves the same thread in the folder chosen above—no separate forwarding rule needed.
              </p>
              <label className="inbox-new-thread-field">
                To (email addresses)
                <input
                  onChange={(event) => setSendTo(event.target.value)}
                  placeholder="colleague@outlook.com, vendor@fabrikam.com"
                  required
                  value={sendTo}
                />
              </label>
              <label className="inbox-new-thread-field">
                Cc (optional)
                <input onChange={(event) => setSendCc(event.target.value)} placeholder="cc@company.com" value={sendCc} />
              </label>
              <label className="inbox-new-thread-field">
                Subject
                <input
                  minLength={2}
                  onChange={(event) => setSendSubject(event.target.value)}
                  required
                  value={sendSubject}
                />
              </label>
              <label className="inbox-new-thread-field">
                Message body
                <textarea
                  onChange={(event) => setSendBody(event.target.value)}
                  required
                  rows={6}
                  value={sendBody}
                />
              </label>
              <button className="primary-action inbox-new-thread-submit" disabled={outlookSending || outlookImporting || submitting || deltaSyncing} type="submit">
                {outlookSending ? "Sending…" : "Send & export to folder"}
              </button>
              {sendResult ? (
                <p className={sendResult.kind === "err" ? "composer-error" : "muted-inline"} role={sendResult.kind === "ok" ? "status" : undefined}>
                  {sendResult.message}
                </p>
              ) : null}
            </form>
          </>
        ) : (
          <div className="inbox-outlook-disabled">
            <p className="muted-inline">
              <strong>Outlook send & import</strong> need Microsoft Entra app credentials (<code className="ai-code">AZURE_AD_CLIENT_ID</code> /{" "}
              <code className="ai-code">AZURE_AD_CLIENT_SECRET</code>) and Microsoft Login. Core inbox, documents, workflows, and AI run without SSO.
            </p>
          </div>
        )}
        </>
      ) : (
        <div className="doc-upload-empty">
          <LockKeyhole size={18} aria-hidden="true" />
          <p>Switch to a user with write access to a department folder to start a new thread.</p>
        </div>
      )}

      <div className="thread-list">
        {communications.length === 0 ? (
          <p className="panel-empty" role="status">
            {emptyThreadsMessage}
          </p>
        ) : (
          communications.map((item) => (
            <article className="thread-row" key={item.id}>
              <div className={`priority-dot ${item.priority.toLowerCase()}`} />
              <div className="thread-row-content">
                <div className="row-kicker row-kicker-with-copy">
                  <span className="row-kicker-text">
                    {item.kind}
                    {item.reference ? ` / ${item.reference}` : ""}
                  </span>
                  {item.reference ? (
                    <CopyTextButton ariaLabel={`Copy reference ${item.reference}`} text={item.reference} variant="icon" />
                  ) : null}
                </div>
                <button
                  aria-label={`Search workspace for: ${item.subject}`}
                  className="thread-row-hit"
                  onClick={() => onThreadSearch(item)}
                  type="button"
                >
                  <h3>{item.subject}</h3>
                  <p>{item.preview}</p>
                  <span>{folders.find((folder) => folder.id === item.folderId)?.name ?? "Unassigned"} / {item.participants.join(", ")}</span>
                </button>
                <div className="thread-row-ai">
                  <button
                    className="secondary-action thread-summary-btn"
                    disabled={summaryBusyId === item.id}
                    onClick={() => void summarizeThread(item)}
                    type="button"
                  >
                    <Sparkles size={15} aria-hidden="true" />
                    {summaryBusyId === item.id ? "Summarizing…" : "AI summary"}
                  </button>
                  {threadSummaries[item.id] ? (
                    <pre className="thread-ai-summary">{threadSummaries[item.id]}</pre>
                  ) : null}
                </div>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}

function DocumentsView({
  documents,
  folders,
  onDocumentSearch,
  onDocumentsDirty,
  projectId,
  snapshot,
  tenantId,
  userId,
  workspaceQuery,
  writableFolders
}: {
  documents: ReturnType<typeof getDocumentsForProject>;
  folders: ReturnType<typeof getFoldersForProject>;
  onDocumentSearch: (document: DocumentRecord) => void;
  onDocumentsDirty: () => void;
  projectId: string;
  snapshot: WorkspaceSnapshot;
  tenantId: string;
  userId: string;
  workspaceQuery: string;
  writableFolders: DepartmentFolder[];
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadFolderId, setUploadFolderId] = useState(writableFolders[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [tags, setTags] = useState("");
  const [aiSuggestTags, setAiSuggestTags] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editStatus, setEditStatus] = useState<DocumentRecord["status"]>("Draft");
  const [editTags, setEditTags] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEditId, setSavingEditId] = useState<string | null>(null);
  const [fileDragActive, setFileDragActive] = useState(false);
  const fileDragDepthRef = useRef(0);
  const [selectedFileLabel, setSelectedFileLabel] = useState<string | null>(null);
  const emptyDocumentsMessage = workspaceQuery.trim()
    ? "No documents match your search or visible folders. Try another query or clear the search box."
    : "No documents in this project for your visible folders. Upload a file or ask for access to more departments.";

  useEffect(() => {
    if (writableFolders.length === 0) {
      return;
    }

    if (!writableFolders.some((folder) => folder.id === uploadFolderId)) {
      setUploadFolderId(writableFolders[0].id);
    }
  }, [uploadFolderId, writableFolders]);

  async function deleteDocument(document: DocumentRecord) {
    if (!userId) {
      return;
    }

    if (
      !window.confirm(
        `Remove "${document.title}" from the repository? Linked approval tasks will be removed. This cannot be undone.`
      )
    ) {
      return;
    }

    setDeletingId(document.id);

    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(document.id)}`, { method: "DELETE" });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not remove document.");
      }

      onDocumentsDirty();
    } catch (caught) {
      setUploadError(caught instanceof Error ? caught.message : "Could not remove document.");
    } finally {
      setDeletingId(null);
    }
  }

  function startEdit(document: DocumentRecord) {
    setEditingId(document.id);
    setEditTitle(document.title);
    setEditStatus(document.status);
    setEditTags(document.tags.join(", "));
    setEditError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditError(null);
  }

  async function saveMetadata(document: DocumentRecord) {
    if (!userId) {
      return;
    }

    const trimmedTitle = editTitle.trim();

    if (!trimmedTitle) {
      setEditError("Title is required.");
      return;
    }

    setSavingEditId(document.id);
    setEditError(null);

    const tagsArr = editTags.split(",").map((segment) => segment.trim()).filter(Boolean);

    try {
      const response = await fetch(`/api/documents/${encodeURIComponent(document.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          userId,
          title: trimmedTitle,
          status: editStatus,
          tags: tagsArr
        })
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not update document.");
      }

      cancelEdit();
      onDocumentsDirty();
    } catch (caught) {
      setEditError(caught instanceof Error ? caught.message : "Could not update document.");
    } finally {
      setSavingEditId(null);
    }
  }

  async function uploadFile(file: File) {
    if (!userId || !projectId || !tenantId || !uploadFolderId) {
      setUploadError("Choose a project and folder with write access.");
      return;
    }

    if (!file || file.size === 0) {
      setUploadError("Choose a non-empty file.");
      return;
    }

    setSelectedFileLabel(file.name);
    setUploading(true);
    setUploadError(null);

    const formData = new FormData();

    formData.set("tenantId", tenantId);
    formData.set("projectId", projectId);
    formData.set("folderId", uploadFolderId);
    formData.set("userId", userId);

    if (title.trim()) {
      formData.set("title", title.trim());
    }

    if (tags.trim()) {
      formData.set("tags", tags.trim());
    }

    if (aiSuggestTags && !tags.trim()) {
      formData.set("aiSuggestTags", "true");
    }

    try {
      const response = await fetch("/api/documents", {
        method: "POST",
        body: formData
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Upload failed.");
      }

      onDocumentsDirty();
      setTitle("");
      setTags("");
      setSelectedFileLabel(null);

      const input = fileRef.current;

      if (input) {
        input.value = "";
      }
    } catch (caught) {
      setUploadError(caught instanceof Error ? caught.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function submitUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = fileRef.current;
    const file = input?.files?.[0];

    if (!file) {
      setUploadError("Choose a file, project, and folder with write access.");
      return;
    }

    await uploadFile(file);
  }

  function handleFileDragEnter(event: DragEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    fileDragDepthRef.current += 1;
    setUploadError(null);
    setFileDragActive(true);
  }

  function handleFileDragLeave(event: DragEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    fileDragDepthRef.current -= 1;

    if (fileDragDepthRef.current <= 0) {
      fileDragDepthRef.current = 0;
      setFileDragActive(false);
    }
  }

  function handleFileDragOver(event: DragEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
  }

  async function handleFileDrop(event: DragEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    fileDragDepthRef.current = 0;
    setFileDragActive(false);

    const file = event.dataTransfer.files?.[0];

    if (!file) {
      return;
    }

    await uploadFile(file);
  }

  return (
    <div className="panel-stack">
      <div className="panel-heading">
        <FileSearch size={18} aria-hidden="true" />
        <h2>Server-stored document repository</h2>
      </div>

      {writableFolders.length > 0 ? (
        <form
          className={`doc-upload-panel${fileDragActive ? " doc-upload-panel--drop" : ""}`}
          onDragEnter={(event) => handleFileDragEnter(event)}
          onDragLeave={(event) => handleFileDragLeave(event)}
          onDragOver={(event) => handleFileDragOver(event)}
          onDrop={(event) => void handleFileDrop(event)}
          onSubmit={(event) => void submitUpload(event)}
        >
          <div className="doc-upload-heading">
            <Upload size={18} aria-hidden="true" />
            <span>Upload to folder</span>
          </div>
          {fileDragActive ? (
            <p aria-live="polite" className="doc-drop-hint">
              Drop a file here to upload…
            </p>
          ) : null}
          <div className="doc-upload-grid">
            <label>
              Target folder
              <select onChange={(event) => setUploadFolderId(event.target.value)} value={uploadFolderId}>
                {writableFolders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              File
              <input
                accept="*/*"
                onChange={(event) => {
                  const next = event.target.files?.[0];
                  setSelectedFileLabel(next?.name ?? null);
                }}
                ref={fileRef}
                required
                type="file"
              />
            </label>
          </div>
          {selectedFileLabel ? (
            <p aria-live="polite" className="doc-selected-file">
              <span className="doc-selected-file-label">{uploading ? "Uploading" : "Selected file"}</span>
              <strong className="doc-selected-file-name">{selectedFileLabel}</strong>
            </p>
          ) : null}
          <label className="doc-upload-field">
            Title (optional)
            <input onChange={(event) => setTitle(event.target.value)} placeholder="Defaults to file name" value={title} />
          </label>
          <label className="doc-upload-field">
            Tags (optional)
            <input
              onChange={(event) => setTags(event.target.value)}
              placeholder="comma-separated e.g. vendor, milestone"
              value={tags}
            />
          </label>
          <label className="doc-upload-ai-tags">
            <input
              checked={aiSuggestTags}
              disabled={Boolean(tags.trim())}
              onChange={(event) => setAiSuggestTags(event.target.checked)}
              type="checkbox"
            />
            <span>Suggest tags with AI when tags are empty (demo heuristics, or OPENAI_API_KEY).</span>
          </label>
          <button className="primary-action doc-upload-submit" disabled={uploading} type="submit">
            <Upload size={16} aria-hidden="true" />
            {uploading ? "Uploading" : "Upload document"}
          </button>
          {uploadError ? <p className="composer-error">{uploadError}</p> : null}
        </form>
      ) : (
        <div className="doc-upload-empty">
          <LockKeyhole size={18} aria-hidden="true" />
          <p>Switch to a user with Write, Approve, or Admin access to upload files into a department folder.</p>
        </div>
      )}

      <div className="folder-summary-grid">
        {folders.map((folder) => {
          const count = documents.filter((document) => document.folderId === folder.id).length;

          return (
            <article className="folder-summary" key={folder.id}>
              <FolderClosed size={18} aria-hidden="true" />
              <div>
                <h3>{folder.name}</h3>
                <p>{folder.ownerRole} / {folder.confidentiality}</p>
              </div>
              <strong>{count}</strong>
            </article>
          );
        })}
      </div>
      {documents.length === 0 ? (
        <p className="panel-empty" role="status">
          {emptyDocumentsMessage}
        </p>
      ) : (
        <div className="document-table" role="table" aria-label="Documents">
          {documents.map((document) => {
          const canWrite = canWriteToFolder(getFolderPermissionForUser(snapshot, userId, document.folderId));
          const isEditing = editingId === document.id;
          const documentStatuses: DocumentRecord["status"][] = ["Draft", "In Review", "Approved", "Signed"];

          return (
            <article className="document-row" key={document.id}>
              <FileText size={19} aria-hidden="true" />
              <div className="document-row-main">
                {isEditing ? (
                  <>
                    <h3>{document.title}</h3>
                    <p>
                      {folders.find((folder) => folder.id === document.folderId)?.name ?? "Unassigned"} / {document.reference}
                      {typeof document.sizeBytes === "number" ? ` / ${(document.sizeBytes / 1024).toFixed(1)} KB` : ""}
                    </p>
                  </>
                ) : (
                  <button
                    aria-label={`Search workspace for: ${document.title}`}
                    className="document-row-hit"
                    onClick={() => onDocumentSearch(document)}
                    type="button"
                  >
                    <h3>{document.title}</h3>
                    <p>
                      {folders.find((folder) => folder.id === document.folderId)?.name ?? "Unassigned"} / {document.reference}
                      {typeof document.sizeBytes === "number" ? ` / ${(document.sizeBytes / 1024).toFixed(1)} KB` : ""}
                    </p>
                  </button>
                )}
              </div>
              <span>v{document.version}</span>
              <strong>{document.status}</strong>
              <div className="document-row-actions">
                <CopyTextButton
                  ariaLabel={`Copy document reference ${document.reference}`}
                  text={document.reference}
                  variant="icon"
                />
                {document.storageKey && userId ? (
                  <a className="doc-download-link" href={`/api/documents/${encodeURIComponent(document.id)}/file`}>
                    Download
                  </a>
                ) : null}
                {canWrite && userId && !isEditing ? (
                  <button
                    aria-label={`Edit ${document.title}`}
                    className="doc-edit-btn"
                    onClick={() => startEdit(document)}
                    type="button"
                  >
                    <Pencil size={15} aria-hidden="true" />
                    Edit
                  </button>
                ) : null}
                {canWrite && userId ? (
                  <button
                    aria-label={`Remove ${document.title}`}
                    className="doc-remove-btn"
                    disabled={deletingId === document.id || isEditing}
                    onClick={() => void deleteDocument(document)}
                    type="button"
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    {deletingId === document.id ? "Removing" : "Remove"}
                  </button>
                ) : null}
              </div>
              {isEditing ? (
                <div className="document-row-editor">
                  <label className="document-row-editor-field">
                    Title
                    <input onChange={(event) => setEditTitle(event.target.value)} type="text" value={editTitle} />
                  </label>
                  <label className="document-row-editor-field">
                    Status
                    <select onChange={(event) => setEditStatus(event.target.value as DocumentRecord["status"])} value={editStatus}>
                      {documentStatuses.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="document-row-editor-field document-row-editor-field-wide">
                    Tags
                    <input
                      onChange={(event) => setEditTags(event.target.value)}
                      placeholder="comma-separated"
                      type="text"
                      value={editTags}
                    />
                  </label>
                  {editError ? <p className="composer-error document-row-editor-error">{editError}</p> : null}
                  <div className="document-row-editor-actions">
                    <button
                      className="primary-action"
                      disabled={savingEditId === document.id || !editTitle.trim()}
                      onClick={() => void saveMetadata(document)}
                      type="button"
                    >
                      {savingEditId === document.id ? "Saving" : "Save changes"}
                    </button>
                    <button
                      className="doc-edit-cancel"
                      disabled={savingEditId === document.id}
                      onClick={cancelEdit}
                      type="button"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}
        </div>
      )}
    </div>
  );
}

function WorkflowView({
  baseTaskCount,
  documents,
  folders,
  onWorkflowSearch,
  onWorkflowsDirty,
  tasks,
  userId,
  workspaceQuery
}: {
  baseTaskCount: number;
  documents: ReturnType<typeof getDocumentsForProject>;
  folders: ReturnType<typeof getFoldersForProject>;
  onWorkflowSearch: (task: WorkflowTask, linkedDocument: DocumentRecord | undefined) => void;
  onWorkflowsDirty: () => void;
  tasks: WorkflowTask[];
  userId: string;
  workspaceQuery: string;
}) {
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const statuses: WorkflowTask["status"][] = [
    "Drafting",
    "Department Review",
    "Manager Approval",
    "Ready to Send",
    "Blocked"
  ];

  async function submitStatus(taskId: string, status: WorkflowTask["status"]) {
    if (!userId) {
      return;
    }

    setBusyTaskId(taskId);

    try {
      const response = await fetch("/api/workflows", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ taskId, userId, status })
      });

      if (response.ok) {
        onWorkflowsDirty();
      }
    } finally {
      setBusyTaskId(null);
    }
  }

  const searchActive = workspaceQuery.trim().length > 0;
  const searchExcludedAllTasks = searchActive && tasks.length === 0 && baseTaskCount > 0;

  return (
    <div className="panel-stack">
      <div className="panel-heading">
        <Workflow size={18} aria-hidden="true" />
        <h2>Department approval workflow</h2>
      </div>
      {searchExcludedAllTasks ? (
        <p className="panel-empty" role="status">
          No approval tasks are linked to documents that match your search. Clear the search box to see all{" "}
          {baseTaskCount} task{baseTaskCount === 1 ? "" : "s"} in this project.
        </p>
      ) : null}
      <div className={`workflow-lanes${searchExcludedAllTasks ? " workflow-lanes--hidden" : ""}`}>
        {statuses.map((status) => (
          <section className="workflow-lane" key={status}>
            <h3>{status}</h3>
            {tasks.filter((task) => task.status === status).length === 0 ? (
              <p className="workflow-lane-empty">No tasks in this stage.</p>
            ) : (
              tasks
                .filter((task) => task.status === status)
                .map((task) => {
                const folder = folders.find((candidate) => candidate.id === task.folderId);
                const document = documents.find((candidate) => candidate.id === task.documentId);
                const nextStatus = getNextWorkflowStatus(task.status);
                const isBusy = busyTaskId === task.id;

                return (
                  <article className="workflow-card" key={task.id}>
                    <button
                      aria-label={`Search workspace for this approval: ${task.title}`}
                      className="workflow-card-hit"
                      onClick={() => onWorkflowSearch(task, document)}
                      type="button"
                    >
                      <div className="workflow-card-heading">
                        {task.risk === "High" ? (
                          <AlertTriangle size={16} aria-hidden="true" />
                        ) : (
                          <CheckCircle2 size={16} aria-hidden="true" />
                        )}
                        <strong>{task.title}</strong>
                      </div>
                      <p>{task.nextAction}</p>
                    </button>
                    <div className="workflow-meta">
                      <span className="workflow-pill">{folder?.name ?? "Unassigned"}</span>
                      <span className="workflow-meta-ref">
                        <span className="workflow-pill">{document?.reference ?? task.documentId}</span>
                        {document?.reference ? (
                          <CopyTextButton
                            ariaLabel={`Copy document reference ${document.reference}`}
                            text={document.reference}
                            variant="icon"
                          />
                        ) : null}
                      </span>
                      <span className="workflow-pill">{task.risk} risk</span>
                    </div>
                    <div className="workflow-card-actions">
                      {nextStatus ? (
                        <button
                          className="workflow-action workflow-action-primary"
                          disabled={!userId || isBusy}
                          onClick={() => void submitStatus(task.id, nextStatus)}
                          type="button"
                        >
                          <ChevronRight size={15} aria-hidden="true" />
                          {isBusy ? "Saving" : `Advance to ${nextStatus}`}
                        </button>
                      ) : null}
                      {task.status !== "Blocked" ? (
                        <button
                          className="workflow-action"
                          disabled={!userId || isBusy}
                          onClick={() => void submitStatus(task.id, "Blocked")}
                          type="button"
                        >
                          <Ban size={15} aria-hidden="true" />
                          Block
                        </button>
                      ) : (
                        <button
                          className="workflow-action workflow-action-primary"
                          disabled={!userId || isBusy}
                          onClick={() => void submitStatus(task.id, "Department Review")}
                          type="button"
                        >
                          Unblock
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

function AiView({
  onDraftLetter,
  projectId,
  snapshot,
  tenantId,
  userId
}: {
  onDraftLetter: () => void;
  projectId: string;
  snapshot: WorkspaceSnapshot;
  tenantId: string;
  userId: string;
}) {
  const [assistantOutput, setAssistantOutput] = useState<{ title: string; text: string } | null>(null);
  const [chatInput, setChatInput] = useState("");
  const [briefBusy, setBriefBusy] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const [aiStatus, setAiStatus] = useState<{ mode: string; model: string; hint: string } | null>(null);

  const projectCommunications = useMemo(
    () =>
      snapshot.communications.filter(
        (item) => item.projectId === projectId && item.tenantId === tenantId
      ),
    [projectId, snapshot.communications, tenantId]
  );
  const projectDocuments = useMemo(
    () => snapshot.documents.filter((item) => item.projectId === projectId && item.tenantId === tenantId),
    [projectId, snapshot.documents, tenantId]
  );

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const response = await fetch("/api/ai/status");
        const data = (await response.json()) as { mode?: string; model?: string; hint?: string };

        if (!cancelled && response.ok && data.mode) {
          setAiStatus({
            mode: data.mode,
            model: data.model ?? "",
            hint: typeof data.hint === "string" ? data.hint : ""
          });
        }
      } catch {
        // ignore
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  async function fetchProjectBrief() {
    if (!userId || !projectId || !tenantId) {
      setAssistantOutput({
        title: "Project brief",
        text: "Select a business, project, and acting user before requesting a brief."
      });
      return;
    }

    setBriefBusy(true);

    try {
      const response = await fetch("/api/ai/project-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId, projectId, userId })
      });
      const data = (await response.json()) as { brief?: string; error?: string; mode?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Brief request failed.");
      }

      const modeLine = data.mode === "openai" ? "Live model" : "Demo AI";
      setAssistantOutput({
        title: `Project brief (${modeLine})`,
        text: data.brief ?? ""
      });
    } catch (caught) {
      setAssistantOutput({
        title: "Project brief",
        text: caught instanceof Error ? caught.message : "Brief request failed."
      });
    } finally {
      setBriefBusy(false);
    }
  }

  async function sendChat() {
    const trimmed = chatInput.trim();

    if (!userId || !projectId || !tenantId) {
      setAssistantOutput({
        title: "Assistant",
        text: "Select a business, project, and acting user before chatting."
      });
      return;
    }

    if (trimmed.length < 2) {
      setAssistantOutput({ title: "Assistant", text: "Enter a question (at least two characters)." });
      return;
    }

    setChatBusy(true);

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId, projectId, userId, message: trimmed })
      });
      const data = (await response.json()) as { reply?: string; error?: string; mode?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Chat request failed.");
      }

      const modeLine = data.mode === "openai" ? "Live model" : "Demo AI";
      setAssistantOutput({
        title: `Assistant (${modeLine})`,
        text: data.reply ?? ""
      });
    } catch (caught) {
      setAssistantOutput({
        title: "Assistant",
        text: caught instanceof Error ? caught.message : "Chat request failed."
      });
    } finally {
      setChatBusy(false);
    }
  }

  return (
    <div className="panel-stack">
      <div className="panel-heading">
        <Bot size={18} aria-hidden="true" />
        <h2>AI copilot workspace</h2>
      </div>

      {aiStatus ? (
        <div className={`ai-mode-pill${aiStatus.mode === "openai" ? " ai-mode-pill--live" : ""}`}>
          <Sparkles size={16} aria-hidden="true" />
          <span>
            {aiStatus.mode === "openai" ? `Live model · ${aiStatus.model}` : "Demo AI (no API key)"}
          </span>
        </div>
      ) : null}

      <p className="ai-entra-note">
        Microsoft Entra ID is optional here: copilot and drafts work offline or with{" "}
        <code className="ai-code">OPENAI_API_KEY</code>. Use Entra later for sign-in and Outlook import.
      </p>

      <div className="copilot-prompt">
        <Sparkles size={20} aria-hidden="true" />
        <p>
          Ask questions about this project&apos;s threads, documents, and approvals—or generate a structured brief.
          Letter drafts from the composer can optionally be refined by your configured model.
        </p>
      </div>

      <label className="ai-chat-field">
        <span>Ask the assistant</span>
        <textarea
          onChange={(event) => setChatInput(event.target.value)}
          placeholder="e.g. What should we prioritize this week? Any blocked approvals?"
          rows={3}
          value={chatInput}
        />
      </label>

      <div className="ai-actions">
        <button disabled={chatBusy || briefBusy} onClick={() => void sendChat()} type="button">
          {chatBusy ? "Thinking" : "Send question"}
        </button>
        <button disabled={briefBusy || chatBusy} onClick={() => void fetchProjectBrief()} type="button">
          {briefBusy ? "Generating" : "Project brief"}
        </button>
        <button
          onClick={() => {
            const bullets = summarizeWorkspace(snapshot);
            const threadLines = projectCommunications
              .slice(0, 5)
              .map((item) => `• [${item.kind}] ${item.subject}${item.reference ? ` (${item.reference})` : ""}`);
            setAssistantOutput({
              title: "Quick pulse (client)",
              text: [...bullets.map((b) => `• ${b}`), "", "Recent threads:", ...threadLines].join("\n")
            });
          }}
          type="button"
        >
          Quick pulse
        </button>
        <button onClick={onDraftLetter} type="button">
          Open letter composer
        </button>
        <button
          onClick={() => {
            const tagCounts = new Map<string, number>();

            for (const document of projectDocuments) {
              for (const tag of document.tags) {
                tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
              }
            }

            const ranked = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
            const lines =
              ranked.length === 0
                ? ["No document tags in this project yet."]
                : ranked.map(([tag, count]) => `• ${tag} (${count} document${count === 1 ? "" : "s"})`);
            setAssistantOutput({
              title: "Tag taxonomy (client)",
              text: ["Suggested taxonomy from repository tags:", ...lines].join("\n")
            });
          }}
          type="button"
        >
          Classify from tags
        </button>
      </div>

      {assistantOutput ? (
        <div className="ai-output" role="status">
          <div className="ai-output-header">{assistantOutput.title}</div>
          <pre className="ai-output-body">{assistantOutput.text}</pre>
        </div>
      ) : null}

      <div className="timeline">
        <div>
          <Clock3 size={16} aria-hidden="true" />
          <span>Retrieval: project threads, documents, workflow tasks—scoped to tenant and acting user.</span>
        </div>
        <div>
          <ShieldCheck size={16} aria-hidden="true" />
          <span>Human approval required before external send or document mutation.</span>
        </div>
      </div>
    </div>
  );
}
