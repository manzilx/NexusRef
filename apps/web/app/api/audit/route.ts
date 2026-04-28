import { getAuditEntriesForTenant } from "@/lib/audit-log";
import { getWorkspaceSnapshot } from "@/lib/workspace-store";
import { resolveActingUserId } from "@/lib/session";
import { userBelongsToTenant } from "@nexusref/domain";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tenantId = url.searchParams.get("tenantId") ?? "";
  const userId = await resolveActingUserId(request, url.searchParams.get("userId"));
  const limitParam = url.searchParams.get("limit");
  const limit = Math.min(100, Math.max(1, limitParam ? Number.parseInt(limitParam, 10) || 30 : 30));

  if (!tenantId || !userId) {
    return Response.json(
      { error: "tenantId is required, and acting user must be set (session cookie or userId query)." },
      { status: 400 }
    );
  }

  const snapshot = await getWorkspaceSnapshot();

  if (!userBelongsToTenant(snapshot, userId, tenantId)) {
    return Response.json({ error: "User is not a member of this tenant." }, { status: 403 });
  }

  const entries = await getAuditEntriesForTenant(tenantId, limit);

  return Response.json({ entries });
}
