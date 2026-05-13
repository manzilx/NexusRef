import {
  assertThreadReadAccess,
  runThreadSummaryLlm,
  assertAiProjectAccess
} from "@/lib/ai-runtime";
import { resolveActingUserId } from "@/lib/session";
import { getWorkspaceSnapshot } from "@/lib/workspace-store";

export async function POST(request: Request) {
  const raw: unknown = await request.json().catch(() => null);

  if (!raw || typeof raw !== "object") {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const body = raw as Record<string, unknown>;
  const communicationId = typeof body.communicationId === "string" ? body.communicationId.trim() : "";
  const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : "";
  const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
  const explicitUserId = typeof body.userId === "string" ? body.userId : "";
  const resolvedUserId = await resolveActingUserId(request, explicitUserId);

  if (!communicationId || !tenantId || !projectId) {
    return Response.json({ error: "communicationId, tenantId, and projectId are required." }, { status: 400 });
  }

  const snapshot = await getWorkspaceSnapshot();
  const access = assertAiProjectAccess(snapshot, tenantId, projectId, resolvedUserId);

  if (!access.ok) {
    return Response.json({ error: access.error }, { status: access.status });
  }

  const communication = snapshot.communications.find(
    (c) => c.id === communicationId && c.tenantId === tenantId && c.projectId === projectId
  );

  if (!communication) {
    return Response.json({ error: "Thread not found in this project." }, { status: 404 });
  }

  const readCheck = assertThreadReadAccess(snapshot, communication, resolvedUserId);

  if (!readCheck.ok) {
    return Response.json({ error: readCheck.error }, { status: readCheck.status });
  }

  const folder = snapshot.folders.find((f) => f.id === communication.folderId);
  const folderLabel = folder?.name ?? communication.folderId;

  try {
    const { text, mode } = await runThreadSummaryLlm(communication, folderLabel);

    return Response.json({ summary: text, mode });
  } catch (caught) {
    return Response.json(
      { error: caught instanceof Error ? caught.message : "Summary failed." },
      { status: 502 }
    );
  }
}
