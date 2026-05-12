import type { WorkspaceSnapshot } from "@nexusref/domain";
import { userBelongsToTenant } from "@nexusref/domain";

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
