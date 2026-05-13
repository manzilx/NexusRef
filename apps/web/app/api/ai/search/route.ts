import {
  assertAiProjectAccess,
  assistedSearchWorkspace,
  getAiPublicMode
} from "@/lib/ai-runtime";
import { resolveActingUserId } from "@/lib/session";
import { getWorkspaceSnapshot } from "@/lib/workspace-store";
import { searchWorkspace } from "@nexusref/domain";

export async function POST(request: Request) {
  const raw: unknown = await request.json().catch(() => null);

  if (!raw || typeof raw !== "object") {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const body = raw as Record<string, unknown>;
  const query = typeof body.query === "string" ? body.query : "";
  const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : "";
  const projectId = typeof body.projectId === "string" ? body.projectId.trim() : undefined;
  const folderId = typeof body.folderId === "string" ? body.folderId.trim() : undefined;
  const assist = body.assist !== false;
  const explicitUserId = typeof body.userId === "string" ? body.userId : "";
  const resolvedUserId = await resolveActingUserId(request, explicitUserId);

  if (!tenantId) {
    return Response.json({ error: "tenantId is required." }, { status: 400 });
  }

  const userId = resolvedUserId.length > 0 ? resolvedUserId : undefined;
  const snapshot = await getWorkspaceSnapshot();

  if (assist && userId && projectId) {
    const access = assertAiProjectAccess(snapshot, tenantId, projectId, userId);

    if (!access.ok) {
      return Response.json({ error: access.error }, { status: access.status });
    }
  }

  const input = {
    query,
    tenantId,
    projectId,
    folderId: folderId === "all" ? undefined : folderId,
    userId
  };

  if (!assist) {
    const result = searchWorkspace(snapshot, input);

    return Response.json({
      ...result,
      searchQueries: query.trim() ? [query.trim()] : [""],
      mode: getAiPublicMode(),
      assistEnabled: false
    });
  }

  const { result, queries, mode } = await assistedSearchWorkspace(snapshot, input, query);

  return Response.json({
    ...result,
    searchQueries: queries,
    mode,
    assistEnabled: true
  });
}
