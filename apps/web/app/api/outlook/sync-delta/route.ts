import { createWorkspaceCommunicationWithAudit } from "@/lib/create-communication";
import {
  OUTLOOK_MESSAGE_SELECT_FIELDS,
  outlookParticipantsFromMessage,
  outlookPreviewFromMessage,
  outlookSubjectFromMessage,
  type GraphMessage
} from "@/lib/outlook-graph-message";
import { getMicrosoftGraphAccessToken, getMicrosoftJwtSub } from "@/lib/microsoft-session";
import { resolveActingUserId } from "@/lib/session";
import {
  deleteOutlookDeltaCursor,
  getOutlookDeltaCursor,
  isDatabaseConfigured,
  isOutlookMessageAlreadyImported,
  recordOutlookImportedGraphMessage,
  saveOutlookDeltaCursor
} from "@nexusref/db";
import { isCreateCommunicationRequest, type CreateCommunicationRequest } from "@nexusref/domain";

const MAIL_GRAPH_SEGMENT: Record<"inbox" | "sentitems", string> = {
  inbox: "inbox",
  sentitems: "sentItems"
};

type DeltaPayload = {
  value?: GraphMessage[];
  "@odata.nextLink"?: string;
  "@odata.deltaLink"?: string;
  error?: { code?: string; message?: string };
};

class DeltaExpiredError extends Error {
  constructor() {
    super("Outlook delta sync token expired.");
    this.name = "DeltaExpiredError";
  }
}

function normalizeMailboxSlug(value: unknown): "inbox" | "sentitems" | null {
  if (typeof value !== "string") {
    return null;
  }

  const lowered = value.trim().toLowerCase();

  return lowered === "inbox" || lowered === "sentitems" ? lowered : null;
}

function buildInitialDeltaUrl(mailboxSlug: "inbox" | "sentitems"): string {
  const segment = MAIL_GRAPH_SEGMENT[mailboxSlug];
  const graphUrl = new URL(
    `https://graph.microsoft.com/v1.0/me/mailFolders/${segment}/messages/delta`
  );
  graphUrl.searchParams.set("$select", OUTLOOK_MESSAGE_SELECT_FIELDS);

  return graphUrl.toString();
}

async function consumeDeltaRound(startUrl: string, accessToken: string): Promise<{
  messages: GraphMessage[];
  deltaLink: string | null;
  pagesFetched: number;
}> {
  const messages: GraphMessage[] = [];
  let url: string | null = startUrl;
  let latestDeltaLink: string | null = null;
  let pagesFetched = 0;
  const maxPages = 80;

  while (url !== null && pagesFetched < maxPages) {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });

    const payload = (await response.json().catch(() => null)) as DeltaPayload | null;

    const code = payload?.error?.code;
    const needsReset =
      response.status === 410 || code === "syncStateInvalid" || code === "resyncRequired";

    if (needsReset) {
      throw new DeltaExpiredError();
    }

    if (!response.ok || !payload || typeof payload !== "object") {
      const message =
        payload && typeof payload === "object" && payload.error?.message
          ? payload.error.message!
          : `Microsoft Graph returned ${response.status}.`;

      throw new Error(message);
    }

    pagesFetched++;

    const batch = Array.isArray(payload.value) ? payload.value : [];

    for (const raw of batch) {
      if (raw && typeof raw === "object" && "@removed" in raw) {
        continue;
      }

      if (raw && typeof raw === "object" && typeof raw.id === "string") {
        messages.push(raw as GraphMessage);
      }
    }

    if (payload["@odata.deltaLink"]) {
      latestDeltaLink = payload["@odata.deltaLink"];
    }

    const nextLink = payload["@odata.nextLink"];

    url = typeof nextLink === "string" && nextLink.length > 0 ? nextLink : null;
  }

  if (pagesFetched >= maxPages && url) {
    throw new Error(
      "Outlook delta halted: pagination cap reached. Retry after a minute to continue paging safely."
    );
  }

  if (!latestDeltaLink) {
    throw new Error(
      "Outlook delta response did not include a delta link token. Retry or reset the mailbox cursor."
    );
  }

  return { messages, deltaLink: latestDeltaLink, pagesFetched };
}

export async function POST(request: Request) {
  try {
    return await handleOutlookDeltaSync(request);
  } catch (caught) {
    console.error("[outlook/sync-delta]", caught);
    const message =
      caught instanceof Error ? caught.message : "Outlook delta sync failed unexpectedly.";

    return Response.json({ error: message }, { status: 500 });
  }
}

async function handleOutlookDeltaSync(request: Request): Promise<Response> {
  if (!isDatabaseConfigured()) {
    return Response.json(
      {
        error:
          "Delta sync persistence requires Postgres. Set DATABASE_URL and run prisma db push / migrate so duplicates and cursors are stored."
      },
      { status: 503 }
    );
  }

  const accessToken = await getMicrosoftGraphAccessToken();
  const msUserSub = await getMicrosoftJwtSub();

  if (!accessToken || !msUserSub) {
    return Response.json(
      {
        error:
          "No Microsoft session. Sign in with Microsoft Login, ensure Mail.Read consent, then run delta sync from the inbox."
      },
      { status: 401 }
    );
  }

  const raw: unknown = await request.json().catch(() => null);

  if (!raw || typeof raw !== "object") {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const partial = raw as Record<string, unknown>;
  const mailboxFolder = normalizeMailboxSlug(partial.mailboxFolder ?? "inbox");

  if (!mailboxFolder) {
    return Response.json(
      {
        error: "mailboxFolder must be \"inbox\" or \"sentitems\"."
      },
      { status: 400 }
    );
  }

  if (typeof partial.resetMailboxCursor === "boolean" && partial.resetMailboxCursor) {
    await deleteOutlookDeltaCursor(msUserSub, mailboxFolder);
  }

  const explicitUserId = typeof partial.userId === "string" ? partial.userId : "";
  const resolvedUserId = await resolveActingUserId(request, explicitUserId);

  const tenantId = typeof partial.tenantId === "string" ? partial.tenantId.trim() : "";
  const projectId = typeof partial.projectId === "string" ? partial.projectId.trim() : "";
  const folderId = typeof partial.folderId === "string" ? partial.folderId.trim() : "";

  if (!tenantId || !projectId || !folderId) {
    return Response.json(
      { error: "Body must include tenantId, projectId, and folderId for NexusRef routing." },
      { status: 400 }
    );
  }

  if (!resolvedUserId.trim()) {
    return Response.json(
      { error: "Acting user is required. Choose a user in the sidebar." },
      { status: 400 }
    );
  }

  const initialUrl = buildInitialDeltaUrl(mailboxFolder);
  const cursor = await getOutlookDeltaCursor(msUserSub, mailboxFolder);
  const trimmedCursor = cursor?.deltaLink?.trim();
  const startUrl = trimmedCursor?.length ? trimmedCursor! : initialUrl;

  let round: Awaited<ReturnType<typeof consumeDeltaRound>>;

  try {
    round = await consumeDeltaRound(startUrl, accessToken);
  } catch (caught) {
    if (!(caught instanceof DeltaExpiredError)) {
      throw caught;
    }

    await deleteOutlookDeltaCursor(msUserSub, mailboxFolder);
    round = await consumeDeltaRound(initialUrl, accessToken);
  }

  await saveOutlookDeltaCursor(msUserSub, mailboxFolder, round.deltaLink ?? null);

  const failures: { id: string; error: string }[] = [];
  const created: { id: string; reference?: string; subject: string }[] = [];
  let skippedDuplicates = 0;

  for (const message of round.messages) {
    if (typeof message.id !== "string") {
      continue;
    }

    if (await isOutlookMessageAlreadyImported(tenantId, message.id, message.internetMessageId)) {
      skippedDuplicates++;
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
      importSource: "outlook.delta"
    });

    if (!result.ok) {
      failures.push({ id: message.id, error: result.error });
      continue;
    }

    await recordOutlookImportedGraphMessage({
      tenantId,
      graphMessageId: message.id,
      internetMessageId: message.internetMessageId ?? null,
      communicationId: result.communication.id
    });

    created.push({
      id: result.communication.id,
      reference: result.communication.reference,
      subject: result.communication.subject
    });
  }

  return Response.json({
    mailboxFolder,
    imported: created.length,
    skippedDuplicates,
    skippedFailures: failures.length,
    pagesFetched: round.pagesFetched,
    deltaCursorSaved: Boolean(round.deltaLink),
    communications: created,
    failures: failures.length > 0 ? failures : undefined
  });
}
