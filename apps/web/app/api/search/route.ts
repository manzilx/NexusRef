import { getWorkspaceSnapshot } from "@/lib/workspace-store";
import { resolveActingUserId } from "@/lib/session";
import { searchWorkspace } from "@nexusref/domain";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = url.searchParams.get("query") ?? "";
  const tenantId = url.searchParams.get("tenantId") ?? undefined;
  const projectId = url.searchParams.get("projectId") ?? undefined;
  const folderId = url.searchParams.get("folderId") ?? undefined;
  const resolved = await resolveActingUserId(request, url.searchParams.get("userId"));
  const userId = resolved.length > 0 ? resolved : undefined;

  return Response.json(
    searchWorkspace(await getWorkspaceSnapshot(), { query, tenantId, projectId, folderId, userId })
  );
}
