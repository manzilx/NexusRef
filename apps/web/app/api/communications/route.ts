import { resolveActingUserId } from "@/lib/session";
import { createWorkspaceCommunicationWithAudit } from "@/lib/create-communication";
import { isCreateCommunicationRequest } from "@nexusref/domain";

export async function POST(request: Request) {
  const raw: unknown = await request.json().catch(() => null);

  if (!raw || typeof raw !== "object") {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const partial = raw as Record<string, unknown>;
  const explicitUserId = typeof partial.userId === "string" ? partial.userId : "";
  const resolvedUserId = await resolveActingUserId(request, explicitUserId);
  const body = { ...partial, userId: resolvedUserId } as unknown;

  if (!isCreateCommunicationRequest(body)) {
    return Response.json(
      {
        error:
          "Body must include tenantId, projectId, folderId, userId, kind (Email | Letter | Chat | Meeting), subject (min 2 chars), and preview (min 1 char)."
      },
      { status: 400 }
    );
  }

  const result = await createWorkspaceCommunicationWithAudit(body);

  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json({ communication: result.communication });
}
