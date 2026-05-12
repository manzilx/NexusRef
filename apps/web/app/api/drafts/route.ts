import { getConfiguredOpenAiModel, refineLetterDraftBody } from "@/lib/ai-runtime";
import { recordAuditEvent } from "@/lib/audit-log";
import { resolveActingUserId } from "@/lib/session";
import {
  allocateNextSequence,
  appendCommunication,
  draftRequestToCommunication,
  getWorkspaceSnapshot
} from "@/lib/workspace-store";
import {
  createCommunicationDraft,
  getReferenceTypeForDraft,
  isCommunicationDraftRequest
} from "@nexusref/domain";

export async function POST(request: Request) {
  const raw: unknown = await request.json().catch(() => null);

  if (!raw || typeof raw !== "object") {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const partial = raw as Record<string, unknown>;
  const explicitUserId = typeof partial.userId === "string" ? partial.userId : "";
  const resolvedUserId = await resolveActingUserId(request, explicitUserId);
  const body = { ...partial, userId: resolvedUserId } as unknown;

  if (!isCommunicationDraftRequest(body)) {
    return Response.json(
      {
        error: "Draft request must include tenantId, projectId, folderId, userId, kind, subject, audience, and context."
      },
      { status: 400 }
    );
  }

  const snapshot = await getWorkspaceSnapshot();
  const tenant = snapshot.tenants.find((item) => item.id === body.tenantId);
  const project = snapshot.projects.find((item) => item.id === body.projectId);

  if (!tenant || !project) {
    return Response.json({ error: "Unknown tenant or project." }, { status: 400 });
  }

  const refType = getReferenceTypeForDraft(body.kind);
  const year = new Date().getFullYear();
  const sequence = await allocateNextSequence(tenant.code, project.code, refType, year);

  try {
    let draft = createCommunicationDraft(snapshot, body, { sequence, year, version: 1 });

    try {
      const refined = await refineLetterDraftBody({
        draftBody: draft.body,
        audience: body.audience,
        context: body.context,
        kind: body.kind
      });

      if (refined && refined.length >= 2) {
        draft = {
          ...draft,
          body: refined,
          sourceSummary: [
            ...draft.sourceSummary,
            `Narrative paragraphs refined with ${getConfiguredOpenAiModel()} (human review still required).`
          ]
        };
      }
    } catch {
      // Keep template draft when the model is unavailable or returns unusable output.
    }

    const preview =
      draft.body.length > 2 ? draft.body.slice(0, 3).join(" ").slice(0, 220) : "Draft generated from department context.";
    await appendCommunication(draftRequestToCommunication(body, draft.reference, preview));

    await recordAuditEvent({
      tenantId: body.tenantId,
      userId: body.userId,
      action: "communication.draft_posted",
      entityType: "communication",
      entityId: draft.reference,
      metadata: { subject: body.subject, kind: body.kind, reference: draft.reference }
    });

    return Response.json({ draft });
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : "Unable to create draft."
      },
      { status: 403 }
    );
  }
}
