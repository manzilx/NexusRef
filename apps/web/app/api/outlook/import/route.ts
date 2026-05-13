import { resolveActingUserId } from "@/lib/session";
import { createWorkspaceCommunicationWithAudit } from "@/lib/create-communication";
import { getMicrosoftGraphAccessToken } from "@/lib/microsoft-session";
import {
  OUTLOOK_MESSAGE_SELECT_FIELDS,
  outlookParticipantsFromMessage,
  outlookPreviewFromMessage,
  outlookSubjectFromMessage,
  type GraphMessage
} from "@/lib/outlook-graph-message";
import {
  isDatabaseConfigured,
  isOutlookMessageAlreadyImported,
  recordOutlookImportedGraphMessage
} from "@nexusref/db";
import { isCreateCommunicationRequest, type CreateCommunicationRequest } from "@nexusref/domain";

type GraphListResponse = {
  value?: GraphMessage[];
  error?: { message?: string };
};

function parseTop(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 10;
  }

  return Math.min(25, Math.max(1, Math.floor(value)));
}

export async function POST(request: Request) {
  const accessToken = await getMicrosoftGraphAccessToken();

  if (!accessToken) {
    return Response.json(
      {
        error:
          "No Microsoft Graph access token. Sign in with Microsoft Login, ensure Mail.Read consent, then try again."
      },
      { status: 401 }
    );
  }

  const raw: unknown = await request.json().catch(() => null);

  if (!raw || typeof raw !== "object") {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const partial = raw as Record<string, unknown>;
  const explicitUserId = typeof partial.userId === "string" ? partial.userId : "";
  const resolvedUserId = await resolveActingUserId(request, explicitUserId);
  const top = parseTop(partial.top);

  const tenantId = typeof partial.tenantId === "string" ? partial.tenantId.trim() : "";
  const projectId = typeof partial.projectId === "string" ? partial.projectId.trim() : "";
  const folderId = typeof partial.folderId === "string" ? partial.folderId.trim() : "";

  if (!tenantId || !projectId || !folderId) {
    return Response.json(
      { error: "Body must include tenantId, projectId, and folderId for the import destination." },
      { status: 400 }
    );
  }

  if (!resolvedUserId.trim()) {
    return Response.json(
      { error: "Acting user is required. Choose a user in the sidebar." },
      { status: 400 }
    );
  }

  const graphUsesDedupe = isDatabaseConfigured();

  const graphUrl = new URL("https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages");
  graphUrl.searchParams.set("$top", String(top));
  graphUrl.searchParams.set("$orderby", "receivedDateTime desc");
  graphUrl.searchParams.set("$select", OUTLOOK_MESSAGE_SELECT_FIELDS);

  const graphResponse = await fetch(graphUrl.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const graphPayload = (await graphResponse.json().catch(() => null)) as GraphListResponse | null;

  if (!graphResponse.ok) {
    const graphMessage =
      graphPayload && typeof graphPayload === "object" && graphPayload.error?.message
        ? graphPayload.error.message
        : `Microsoft Graph returned ${graphResponse.status}.`;

    return Response.json({ error: graphMessage }, { status: graphResponse.status === 401 ? 401 : 502 });
  }

  const messages = Array.isArray(graphPayload?.value) ? graphPayload!.value! : [];
  const created: { id: string; reference?: string; subject: string }[] = [];
  const failures: { id: string; error: string }[] = [];
  let skippedDedupe = 0;

  for (const message of messages) {
    if (!message || typeof message.id !== "string") {
      continue;
    }

    if (
      graphUsesDedupe &&
      (await isOutlookMessageAlreadyImported(tenantId, message.id, message.internetMessageId))
    ) {
      skippedDedupe++;
      continue;
    }

    const subject = outlookSubjectFromMessage(message);
    const preview = outlookPreviewFromMessage(message);
    const participants = outlookParticipantsFromMessage(message);

    const body: CreateCommunicationRequest = {
      tenantId,
      projectId,
      folderId,
      userId: resolvedUserId,
      kind: "Email",
      subject,
      preview,
      participants,
      priority: "Normal"
    };

    if (!isCreateCommunicationRequest(body)) {
      failures.push({ id: message.id, error: "Message could not be mapped to a valid thread." });
      continue;
    }

    const result = await createWorkspaceCommunicationWithAudit(body, {
      outlookMessageId: message.id,
      outlookInternetMessageId: message.internetMessageId ?? null,
      outlookReceivedDateTime: message.receivedDateTime ?? message.sentDateTime ?? null,
      importSource: "outlook"
    });

    if (!result.ok) {
      failures.push({ id: message.id, error: result.error });
      continue;
    }

    if (graphUsesDedupe) {
      await recordOutlookImportedGraphMessage({
        tenantId,
        graphMessageId: message.id,
        internetMessageId: message.internetMessageId ?? null,
        communicationId: result.communication.id
      });
    }

    created.push({
      id: result.communication.id,
      reference: result.communication.reference,
      subject: result.communication.subject
    });
  }

  return Response.json({
    imported: created.length,
    skippedDuplicates: skippedDedupe,
    skippedFailures: failures.length,
    communications: created,
    failures: failures.length > 0 ? failures : undefined
  });
}
