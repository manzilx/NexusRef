import type { Communication, SearchInput, SearchResult, WorkspaceSnapshot } from "@nexusref/domain";
import { mergeSearchResults, searchWorkspace, userBelongsToTenant, canReadFolder, getFolderPermissionForUser } from "@nexusref/domain";

export type AiPublicMode = "openai" | "offline";

export function getConfiguredOpenAiModel(): string {
  return process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
}

export function getAiPublicMode(): AiPublicMode {
  return process.env.OPENAI_API_KEY?.trim() ? "openai" : "offline";
}

export function getAiPublicInfo(): { mode: AiPublicMode; model: string } {
  return {
    mode: getAiPublicMode(),
    model: getConfiguredOpenAiModel()
  };
}

type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

async function openAiChat(messages: ChatMessage[]): Promise<string> {
  const key = process.env.OPENAI_API_KEY?.trim();

  if (!key) {
    throw new Error("OpenAI is not configured.");
  }

  const base = (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = getConfiguredOpenAiModel();
  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.35,
      max_tokens: 1100
    })
  });

  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 400);

    throw new Error(detail || `Language model request failed (${response.status}).`);
  }

  const payload: unknown = await response.json();
  const text =
    payload &&
    typeof payload === "object" &&
    Array.isArray((payload as { choices?: unknown }).choices) &&
    (payload as { choices: { message?: { content?: unknown } }[] }).choices[0]?.message?.content;

  if (typeof text !== "string" || !text.trim()) {
    throw new Error("Empty response from language model.");
  }

  return text.trim();
}

const CONTEXT_CHAR_BUDGET = 12_000;

export function projectPulseLines(snapshot: WorkspaceSnapshot, tenantId: string, projectId: string): string[] {
  const comms = snapshot.communications.filter((c) => c.tenantId === tenantId && c.projectId === projectId);
  const critical = comms.filter((c) => c.priority === "Critical").length;
  const docs = snapshot.documents.filter((d) => d.tenantId === tenantId && d.projectId === projectId);
  const inReview = docs.filter((d) => d.status === "In Review").length;
  const tasks = snapshot.workflowTasks.filter((t) => t.tenantId === tenantId && t.projectId === projectId);
  const blocked = tasks.filter((t) => t.status === "Blocked").length;
  const highRisk = tasks.filter((t) => t.risk === "High").length;

  return [
    `This project: ${comms.length} threads (${critical} critical priority).`,
    `Documents: ${docs.length} total, ${inReview} in review.`,
    `Approvals: ${tasks.length} tasks (${blocked} blocked, ${highRisk} high risk).`
  ];
}

export function buildProjectAiContext(
  snapshot: WorkspaceSnapshot,
  tenantId: string,
  projectId: string,
  userId: string | undefined
): string {
  const tenant = snapshot.tenants.find((t) => t.id === tenantId);
  const project = snapshot.projects.find((p) => p.id === projectId && p.tenantId === tenantId);

  if (!tenant || !project) {
    return "";
  }

  const lines: string[] = [
    `Tenant: ${tenant.name} (${tenant.code})`,
    `Project: ${project.name} (${project.code}) — status ${project.status}`,
    `User scope: ${userId ? `acting user id ${userId}` : "not specified (server still scopes data by request IDs)"}`,
    ""
  ];

  const comms = snapshot.communications
    .filter((c) => c.tenantId === tenantId && c.projectId === projectId)
    .slice(0, 40);
  const docs = snapshot.documents
    .filter((d) => d.tenantId === tenantId && d.projectId === projectId)
    .slice(0, 40);
  const tasks = snapshot.workflowTasks
    .filter((t) => t.tenantId === tenantId && t.projectId === projectId)
    .slice(0, 25);

  lines.push("=== Communications (sample) ===");
  for (const c of comms) {
    lines.push(
      `- [${c.kind}] ${c.subject} | ref: ${c.reference ?? "n/a"} | priority: ${c.priority} | preview: ${c.preview.slice(0, 160)}`
    );
  }

  lines.push("", "=== Documents (sample) ===");
  for (const d of docs) {
    lines.push(`- ${d.title} | ${d.reference} | ${d.type} | ${d.status} | tags: ${d.tags.join(", ")}`);
  }

  lines.push("", "=== Workflow tasks (sample) ===");
  for (const t of tasks) {
    lines.push(`- ${t.title} | ${t.status} | risk ${t.risk} | next: ${t.nextAction}`);
  }

  let text = lines.join("\n");

  if (text.length > CONTEXT_CHAR_BUDGET) {
    text = `${text.slice(0, CONTEXT_CHAR_BUDGET)}\n…(context truncated for model limits)`;
  }

  return text;
}

export function offlineProjectBriefFromParts(summaryLines: string[], context: string): string {
  return [
    "NexusRef — project brief (demo AI, no external model).",
    "",
    "Workspace pulse:",
    ...summaryLines.map((line) => `• ${line}`),
    "",
    "Grounded project excerpt:",
    context.slice(0, 6000),
    "",
    "Suggested focus:",
    "• Clear any Critical inbox threads before external sends.",
    "• Move In Review documents through the approval queue.",
    "• Keep references immutable once issued; use new versions for revisions."
  ].join("\n");
}

export function offlineChatReply(userQuestion: string, summaryLines: string[], context: string): string {
  const q = userQuestion.toLowerCase();
  const bullets: string[] = [
    "This reply uses on-device heuristics over your tenant/project slice (no Entra ID or OpenAI required)."
  ];

  if (q.includes("risk") || q.includes("block")) {
    bullets.push("Scan workflow tasks for status Blocked or High risk; pair with Critical-priority threads.");
  }

  if (q.includes("document") || q.includes("upload")) {
    bullets.push("Use Document Vault uploads with metadata; approvals link tasks to those documents.");
  }

  if (q.includes("reference") || q.includes("ref")) {
    bullets.push("Formal references are generated from tenant + project codes; reserve via the reference band before sending.");
  }

  if (q.includes("outlook") || q.includes("email") || q.includes("import")) {
    bullets.push("After Microsoft Entra ID is ready, sign in and use Import from Outlook (Mail.Read) on the inbox.");
  }

  if (bullets.length === 1) {
    bullets.push("Try asking about risks, documents, references, or Outlook import readiness.");
  }

  bullets.push("", "Workspace summary:", ...summaryLines.map((s) => `• ${s}`), "", "Context excerpt:", context.slice(0, 3500));

  return bullets.join("\n");
}

export async function runProjectBriefLlm(context: string, summaryLines: string[]): Promise<{ text: string; mode: AiPublicMode }> {
  if (getAiPublicMode() === "offline") {
    return { mode: "offline", text: offlineProjectBriefFromParts(summaryLines, context) };
  }

  const system = `You are NexusRef, an enterprise communication copilot. Answer ONLY from the provided workspace context. If information is missing, say so. Use clear sections with headings in plain text: Executive summary, Risks & attention, Recommended next actions. No markdown tables. Under 450 words.`;

  const user = `Workspace summary lines:\n${summaryLines.map((l) => `- ${l}`).join("\n")}\n\nDetailed context:\n${context}`;

  const text = await openAiChat([
    { role: "system", content: system },
    { role: "user", content: user }
  ]);

  return { mode: "openai", text };
}

export async function runChatLlm(userQuestion: string, context: string, summaryLines: string[]): Promise<{ text: string; mode: AiPublicMode }> {
  if (getAiPublicMode() === "offline") {
    return { mode: "offline", text: offlineChatReply(userQuestion, summaryLines, context) };
  }

  const system = `You are NexusRef's AI copilot. Use ONLY the workspace context provided; do not invent clients, numbers, or legal facts. If asked for something outside the context, refuse briefly and suggest what data would be needed. Be concise (under 350 words), professional, and actionable.`;

  const user = `Summary:\n${summaryLines.map((l) => `- ${l}`).join("\n")}\n\nContext:\n${context}\n\nUser question:\n${userQuestion}`;

  const text = await openAiChat([
    { role: "system", content: system },
    { role: "user", content: user }
  ]);

  return { mode: "openai", text };
}

export async function refineLetterDraftBody(params: {
  draftBody: string[];
  audience: string;
  context: string;
  kind: string;
}): Promise<string[] | null> {
  if (getAiPublicMode() === "offline") {
    return null;
  }

  const referenceLine = params.draftBody[0] ?? "";
  const closingLine = params.draftBody[params.draftBody.length - 1] ?? "";
  const system = `You rewrite formal business communications. Output plain paragraphs separated by a blank line (double newline). Rules: (1) Do NOT include a subject line. (2) First paragraph must be the salutation (e.g. Dear Name,). (3) Do NOT repeat the reference line verbatim; omit it. (4) End before sign-off; do not write "Regards" or your name. (5) 5–9 paragraphs total. Tone: clear, professional.`;

  const user = `Kind: ${params.kind}\nAudience: ${params.audience}\nContext:\n${params.context}\n\nCurrent draft for tone/structure (reference line for context only):\n${params.draftBody.join("\n\n")}`;

  const text = await openAiChat([
    { role: "system", content: system },
    { role: "user", content: user }
  ]);

  const middle = text
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (middle.length === 0) {
    return null;
  }

  const out: string[] = [referenceLine, ...middle];

  if (closingLine.toLowerCase().startsWith("regards")) {
    out.push(closingLine);
  }

  return out;
}

export function assertAiProjectAccess(
  snapshot: WorkspaceSnapshot,
  tenantId: string,
  projectId: string,
  userId: string
): { ok: true } | { ok: false; status: number; error: string } {
  if (!userId.trim()) {
    return { ok: false, status: 400, error: "Acting user is required for AI endpoints." };
  }

  if (!userBelongsToTenant(snapshot, userId, tenantId)) {
    return { ok: false, status: 403, error: "User is not part of this tenant." };
  }

  const project = snapshot.projects.find((p) => p.id === projectId);

  if (!project || project.tenantId !== tenantId) {
    return { ok: false, status: 400, error: "Unknown project for this tenant." };
  }

  return { ok: true };
}

const SEARCH_STOPWORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "for",
  "to",
  "of",
  "in",
  "on",
  "with",
  "is",
  "are",
  "what",
  "show",
  "all",
  "me",
  "my",
  "find",
  "give",
  "list",
  "tell",
  "about",
  "this",
  "that",
  "please"
]);

export function expandSearchQueriesOffline(naturalLanguage: string): string[] {
  const orig = naturalLanguage.trim();

  if (!orig) {
    return [""];
  }

  const words = orig
    .toLowerCase()
    .split(/[^\p{L}\p{N}_-]+/u)
    .map((w) => w.trim())
    .filter((w) => w.length > 1 && !SEARCH_STOPWORDS.has(w));

  const uniq: string[] = [];
  const seen = new Set<string>();

  const push = (s: string): void => {
    const t = s.trim();

    if (t.length === 0 || seen.has(t)) {
      return;
    }

    seen.add(t);
    uniq.push(t);
  };

  push(orig);

  for (const w of words) {
    push(w);

    if (uniq.length >= 8) {
      break;
    }
  }

  return uniq.slice(0, 8);
}

export async function expandSearchQueries(naturalLanguage: string): Promise<{ queries: string[]; mode: AiPublicMode }> {
  const orig = naturalLanguage.trim();

  if (!orig) {
    return { queries: [""], mode: getAiPublicMode() };
  }

  if (getAiPublicMode() === "offline") {
    return { queries: expandSearchQueriesOffline(orig), mode: "offline" };
  }

  try {
    const text = await openAiChat([
      {
        role: "system",
        content:
          'Return ONLY valid JSON: {"q":["keyword or short phrase", "..."]}. The array q must have 3-7 strings useful for substring matching in document titles and communication subjects. No markdown, no explanation.'
      },
      {
        role: "user",
        content: orig
      }
    ]);

    const parsed = JSON.parse(text) as { q?: unknown };
    const raw = parsed?.q;
    let list: string[] = [];

    if (Array.isArray(raw)) {
      list = raw
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((s) => s.trim())
        .slice(0, 8);
    }

    const merged = [...new Set([orig, ...list])].slice(0, 8);

    return { queries: merged.length > 0 ? merged : expandSearchQueriesOffline(orig), mode: "openai" };
  } catch {
    return { queries: expandSearchQueriesOffline(orig), mode: "offline" };
  }
}

/** Multi-query workspace search: unions hits from expanded keyword strings (Phase 1 NL assist, no vectors). */
export async function assistedSearchWorkspace(
  snapshot: WorkspaceSnapshot,
  input: SearchInput,
  naturalLanguage: string
): Promise<{ result: SearchResult; queries: string[]; mode: AiPublicMode }> {
  const trimmed = naturalLanguage.trim();
  const { queries, mode } = await expandSearchQueries(trimmed.length > 0 ? trimmed : "");
  const resolved =
    trimmed.length === 0
      ? ([""] as string[])
      : queries.filter((q) => q.trim().length > 0).length > 0
        ? queries.filter((q) => q.trim().length > 0)
        : [trimmed];
  const limited = resolved.slice(0, 8);

  if (limited.length <= 1) {
    return {
      result: searchWorkspace(snapshot, { ...input, query: limited[0] ?? "" }),
      queries: limited,
      mode
    };
  }

  return {
    result: mergeSearchResults(...limited.map((q) => searchWorkspace(snapshot, { ...input, query: q }))),
    queries: limited,
    mode
  };
}

export function offlineSuggestTags(title: string, fileName: string): string[] {
  const raw = `${title} ${fileName}`.toLowerCase();
  const parts = raw
    .split(/[^\p{L}\p{N}_-]+/u)
    .map((w) => w.trim())
    .filter((w) => w.length > 1 && !SEARCH_STOPWORDS.has(w))
    .slice(0, 12);

  const uniq = [...new Set(parts)];

  if (uniq.length === 0) {
    return ["upload"];
  }

  return uniq.slice(0, 8);
}

export async function suggestTagsForUpload(params: {
  title: string;
  fileName: string;
}): Promise<{ tags: string[]; mode: AiPublicMode }> {
  const title = params.title.trim() || params.fileName;

  if (getAiPublicMode() === "offline") {
    return { tags: offlineSuggestTags(title, params.fileName), mode: "offline" };
  }

  try {
    const text = await openAiChat([
      {
        role: "system",
        content:
          'Return ONLY valid JSON: {"tags":["lowercase-tag", "..."]}. 4-8 short repository tags (kebab-case or single words), no PII, no file extensions.'
      },
      {
        role: "user",
        content: `File name: ${params.fileName}\nTitle: ${title}`
      }
    ]);

    const parsed = JSON.parse(text) as { tags?: unknown };
    const raw = parsed?.tags;
    let list: string[] = [];

    if (Array.isArray(raw)) {
      list = raw
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((s) => s.trim().toLowerCase().replace(/\s+/g, "-"))
        .slice(0, 8);
    }

    if (list.length === 0) {
      return { tags: offlineSuggestTags(title, params.fileName), mode: "offline" };
    }

    return { tags: list, mode: "openai" };
  } catch {
    return { tags: offlineSuggestTags(title, params.fileName), mode: "offline" };
  }
}

export function offlineThreadSummary(communication: Communication, folderLabel: string): string {
  return [
    "Thread summary (demo AI):",
    `Subject: ${communication.subject}`,
    `Folder: ${folderLabel}`,
    `Kind: ${communication.kind} · Priority: ${communication.priority}`,
    communication.reference ? `Reference: ${communication.reference}` : null,
    `Participants: ${communication.participants.join(", ")}`,
    "",
    "Preview excerpt:",
    communication.preview.slice(0, 800)
  ]
    .filter(Boolean)
    .join("\n");
}

export async function runThreadSummaryLlm(
  communication: Communication,
  folderLabel: string
): Promise<{ text: string; mode: AiPublicMode }> {
  if (getAiPublicMode() === "offline") {
    return { mode: "offline", text: offlineThreadSummary(communication, folderLabel) };
  }

  const user = `Folder: ${folderLabel}\nSubject: ${communication.subject}\nKind: ${communication.kind}\nPriority: ${communication.priority}\nParticipants: ${communication.participants.join(", ")}\nBody preview:\n${communication.preview}`;

  const text = await openAiChat([
    {
      role: "system",
      content:
        "Summarize this internal communication thread in under 120 words. Use bullets. Do not invent facts beyond the text. Note any open questions or risks if implied."
    },
    { role: "user", content: user }
  ]);

  return { mode: "openai", text };
}

export function assertThreadReadAccess(
  snapshot: WorkspaceSnapshot,
  communication: Communication,
  userId: string
): { ok: true } | { ok: false; status: number; error: string } {
  if (!userId.trim()) {
    return { ok: false, status: 400, error: "Acting user is required." };
  }

  if (!userBelongsToTenant(snapshot, userId, communication.tenantId)) {
    return { ok: false, status: 403, error: "User cannot access this tenant." };
  }

  const perm = getFolderPermissionForUser(snapshot, userId, communication.folderId);

  if (!canReadFolder(perm)) {
    return { ok: false, status: 403, error: "Read access to this thread's folder is required." };
  }

  return { ok: true };
}
