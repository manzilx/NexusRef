import { resolveActingUserId } from "@/lib/session";
import { createWorkspaceCommunicationWithAudit } from "@/lib/create-communication";
import { getMicrosoftGraphAccessToken } from "@/lib/microsoft-session";
import { isCreateCommunicationRequest, type CreateCommunicationRequest } from "@nexusref/domain";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_BODY = 100_000;

function parseRecipients(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter((item) => EMAIL.test(item));
  }

  if (typeof value === "string") {
    return Array.from(new Set(value.split(/[,;\n]+/).map((part) => part.trim()).filter((part) => EMAIL.test(part))));
  }

  return [];
}

function previewFromBody(body: string): string {
  const condensed = body.replace(/\s+/g, " ").trim();

  return condensed.length <= 380 ? condensed : `${condensed.slice(0, 377)}…`;
}

export async function POST(request: Request) {
  const accessToken = await getMicrosoftGraphAccessToken();

  if (!accessToken) {
    return Response.json(
      {
        error:
          "No Microsoft Graph access token. Sign in with Microsoft Login and approve Mail.Send, then retry."
      },
      { status: 401 }
    );
  }

  const raw: unknown = await request.json().catch(() => null);

  if (!raw || typeof raw !== "object") {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const bodyPayload = raw as Record<string, unknown>;
  const explicitUserId = typeof bodyPayload.userId === "string" ? bodyPayload.userId : "";
  const resolvedUserId = await resolveActingUserId(request, explicitUserId);

  const tenantId = typeof bodyPayload.tenantId === "string" ? bodyPayload.tenantId.trim() : "";
  const projectId = typeof bodyPayload.projectId === "string" ? bodyPayload.projectId.trim() : "";
  const folderId = typeof bodyPayload.folderId === "string" ? bodyPayload.folderId.trim() : "";
  const subject = typeof bodyPayload.subject === "string" ? bodyPayload.subject.trim() : "";
  const textBody =
    typeof bodyPayload.body === "string" ? bodyPayload.body.replace(/\u0000/g, "").trimEnd() : "";
  const to = parseRecipients(bodyPayload.to);
  const cc = parseRecipients(bodyPayload.cc);

  const allowedPriority =
    bodyPayload.priority === "High" || bodyPayload.priority === "Critical"
      ? bodyPayload.priority
      : ("Normal" as const);

  if (!tenantId || !projectId || !folderId || !resolvedUserId.trim()) {
    return Response.json(
      { error: "tenantId, projectId, folderId, and acting user session are required." },
      { status: 400 }
    );
  }

  if (to.length === 0) {
    return Response.json({ error: "Provide at least one valid `to` email address." }, { status: 400 });
  }

  if (subject.length < 2) {
    return Response.json({ error: "subject must be at least 2 characters." }, { status: 400 });
  }

  if (textBody.length < 1) {
    return Response.json({ error: "body must not be empty." }, { status: 400 });
  }

  if (textBody.length > MAX_BODY) {
    return Response.json({ error: `body must be at most ${MAX_BODY} characters.` }, { status: 400 });
  }

  const graphBody = JSON.stringify({
    message: {
      subject,
      body: {
        contentType: "Text",
        content: textBody
      },
      toRecipients: to.map((address) => ({ emailAddress: { address } })),
      ...(cc.length > 0 ? { ccRecipients: cc.map((address) => ({ emailAddress: { address } })) } : {})
    },
    saveToSentItems: true
  });

  const graphResponse = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: graphBody
  });

  if (!graphResponse.ok) {
    const errText = (await graphResponse.text().catch(() => "")).slice(0, 500);

    return Response.json(
      {
        error: errText || `Microsoft Graph sendMail failed (${graphResponse.status}). Ensure Mail.Send is granted.`
      },
      { status: graphResponse.status === 401 ? 401 : 502 }
    );
  }

  const participants = [
    `To: ${to.join(", ")}`,
    ...(cc.length ? [`Cc: ${cc.join(", ")}`] : [])
  ];

  const commBody: CreateCommunicationRequest = {
    tenantId,
    projectId,
    folderId,
    userId: resolvedUserId,
    kind: "Email",
    subject,
    preview: previewFromBody(textBody),
    participants,
    priority: allowedPriority
  };

  if (!isCreateCommunicationRequest(commBody)) {
    return Response.json({ error: "Could not prepare communication export after send." }, { status: 500 });
  }

  const outcome = await createWorkspaceCommunicationWithAudit(commBody, {
    outboundOutlook: true,
    outlookTo: to,
    outlookCc: cc.length ? cc : undefined,
    messageLength: textBody.length
  });

  if (!outcome.ok) {
    return Response.json(
      {
        error: `${outcome.error} Mail may have left your mailbox — verify Sent Items and reconcile manually.`,
        mailSent: true
      },
      { status: outcome.status }
    );
  }

  return Response.json({
    mailSent: true,
    exported: true,
    communication: outcome.communication
  });
}
