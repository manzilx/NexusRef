export type GraphRecipient = { emailAddress?: { name?: string; address?: string } };

export type GraphMessage = {
  id: string;
  subject?: string | null;
  bodyPreview?: string | null;
  from?: GraphRecipient;
  toRecipients?: GraphRecipient[];
  ccRecipients?: GraphRecipient[];
  internetMessageId?: string | null;
  receivedDateTime?: string | null;
  sentDateTime?: string | null;
};

export function formatOutlookRecipient(recipient: GraphRecipient | undefined): string {
  const addr = recipient?.emailAddress?.address?.trim();
  const name = recipient?.emailAddress?.name?.trim();

  if (name && addr) {
    return `${name} <${addr}>`;
  }

  return addr || name || "";
}

export function outlookParticipantsFromMessage(message: GraphMessage): string[] {
  const from = formatOutlookRecipient(message.from);
  const direct = (message.toRecipients ?? []).map(formatOutlookRecipient).filter(Boolean);
  const cc = (message.ccRecipients ?? [])
    .map((recipient) => {
      const line = formatOutlookRecipient(recipient);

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

export function outlookPreviewFromMessage(message: GraphMessage): string {
  const raw = message.bodyPreview?.trim();

  if (raw && raw.length > 0) {
    return raw.length > 2000 ? `${raw.slice(0, 1997)}…` : raw;
  }

  return "Imported from Outlook.";
}

export function outlookSubjectFromMessage(message: GraphMessage): string {
  const raw = message.subject?.trim();

  if (raw && raw.length >= 2) {
    return raw;
  }

  return "(no subject)";
}

export const OUTLOOK_MESSAGE_SELECT_FIELDS =
  "id,subject,bodyPreview,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,internetMessageId";
