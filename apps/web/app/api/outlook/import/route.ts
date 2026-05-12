import { resolveActingUserId } from "@/lib/session";
import { createWorkspaceCommunicationWithAudit } from "@/lib/create-communication";
import { getMicrosoftGraphAccessToken } from "@/lib/microsoft-session";
import { isCreateCommunicationRequest, type CreateCommunicationRequest } from "@nexusref/domain";

type GraphRecipient = { emailAddress?: { name?: string; address?: string } };

type GraphMessage = {
  id: string;
  subject?: string | null;
  bodyPreview?: string | null;
  from?: GraphRecipient;
  toRecipients?: GraphRecipient[];
  ccRecipients?: GraphRecipient[];
  internetMessageId?: string | null;
  receivedDateTime?: string | null;
};

type GraphListResponse = {
  value?: GraphMessage[];
  error?: { message?: string };
};

function formatRecipient(recipient: GraphRecipient | undefined): string {
  const addr = recipient?.emailAddress?.address?.trim();
  const name = recipient?.emailAddress?.name?.trim();

  if (name && addr) {
    return `${name} <${addr}>`;
  }

  return addr || name || "";
}

function participantsFromMessage(message: GraphMessage): string[] {
  const from = formatRecipient(message.from);

  const direct = (message.toRecipients ?? [])
    .map(formatRecipient)
    .filter(Boolean);

  const cc = (message.ccRecipients ?? [])
    .map((recipient) => {
      const line = formatRecipient(recipient);

      return line ? `Cc: ${line}` : "";
    })
    .filter(Boolean);

  const base: string[] = [];

  if (from) {
    base.push(`From: ${from}`);
  }

  base.push(...direct, ...cc);

  if (base.length === 0) {
    return ["Outlook mailbox"];
  }

  return base;
}

function previewFromMessage(message: GraphMessage): string {
  const raw = message.bodyPreview?.trim();

  if (raw && raw.length > 0) {
    return raw.length > 2000 ? `${raw.slice(0, 1997)}…` : raw;
  }

  return "Imported from Outlook.";
}

function subjectFromMessage(message: GraphMessage): string {
  const raw = message.subject?.trim();

  if (raw && raw.length >= 2) {
    return raw;
  }

  return "(no subject)";
}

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
          "No Microsoft Graph access token. Sign in with Microsoft Login (header), ensure Mail.Read consent, then try again."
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
      { error: "Acting user is required. Choose a user in the sidebar or establish a session." },
      { status: 400 }
    );
  }

  const graphUrl = new URL("https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages");
  graphUrl.searchParams.set("$top", String(top));
  graphUrl.searchParams.set("$orderby", "receivedDateTime desc");
  graphUrl.searchParams.set(
    "$select",
    "id,subject,bodyPreview,from,toRecipients,ccRecipients,receivedDateTime,internetMessageId"
  );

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

  for (const message of messages) {
    if (!message || typeof message.id !== "string") {
      continue;
    }

    const subject = subjectFromMessage(message);
    const preview = previewFromMessage(message);
    const participants = participantsFromMessage(message);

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
      outlookReceivedDateTime: message.receivedDateTime ?? null,
      importSource: "outlook"
    });

    if (!result.ok) {
      failures.push({ id: message.id, error: result.error });
      continue;
    }

    created.push({
      id: result.communication.id,
      reference: result.communication.reference,
      subject: result.communication.subject
    });
  }

  return Response.json({
    imported: created.length,
    skipped: failures.length,
    communications: created,
    failures: failures.length > 0 ? failures : undefined
  });
}
