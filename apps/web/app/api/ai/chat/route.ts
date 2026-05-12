import {
  assertAiProjectAccess,
  buildProjectAiContext,
  projectPulseLines,
  runChatLlm
} from "@/lib/ai-runtime";
import { resolveActingUserId } from "@/lib/session";
import { getWorkspaceSnapshot } from "@/lib/workspace-store";
import { summarizeWorkspace } from "@nexusref/domain";

const MAX_MESSAGE = 2800;

export async function POST(request: Request) {
  const raw: unknown = await request.json().catch(() => null);

  if (!raw || typeof raw !== "object") {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const body = raw as Record<string, unknown>;
  const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : "";
  const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const explicitUserId = typeof body.userId === "string" ? body.userId : "";
  const resolvedUserId = await resolveActingUserId(request, explicitUserId);

  if (!tenantId || !projectId) {
    return Response.json({ error: "tenantId and projectId are required." }, { status: 400 });
  }

  if (message.length < 2 || message.length > MAX_MESSAGE) {
    return Response.json({ error: `message must be 2–${MAX_MESSAGE} characters.` }, { status: 400 });
  }

  const snapshot = await getWorkspaceSnapshot();
  const access = assertAiProjectAccess(snapshot, tenantId, projectId, resolvedUserId);

  if (!access.ok) {
    return Response.json({ error: access.error }, { status: access.status });
  }

  const context = buildProjectAiContext(snapshot, tenantId, projectId, resolvedUserId);
  const summaryLines = [...summarizeWorkspace(snapshot), ...projectPulseLines(snapshot, tenantId, projectId)];

  try {
    const { text, mode } = await runChatLlm(message, context, summaryLines);

    return Response.json({ reply: text, mode });
  } catch (caught) {
    return Response.json(
      { error: caught instanceof Error ? caught.message : "Assistant request failed." },
      { status: 502 }
    );
  }
}
