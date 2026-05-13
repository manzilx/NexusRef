import { Prisma } from "@prisma/client";

import { prisma } from "./client";

/** Returns true if this Graph / internet Message-Id pair was already persisted for the tenant. */
export async function isOutlookMessageAlreadyImported(
  tenantId: string,
  graphMessageId: string,
  internetMessageId?: string | null
): Promise<boolean> {
  const byGraph = await prisma.outlookImportedGraphMessage.findUnique({
    where: {
      tenantId_graphMessageId: { tenantId, graphMessageId }
    }
  });

  if (byGraph) {
    return true;
  }

  const trimmedInternet = internetMessageId?.trim();

  if (!trimmedInternet) {
    return false;
  }

  const duplicate = await prisma.outlookImportedGraphMessage.findFirst({
    where: { tenantId, internetMessageId: trimmedInternet }
  });

  return Boolean(duplicate);
}

export async function recordOutlookImportedGraphMessage(payload: {
  tenantId: string;
  graphMessageId: string;
  internetMessageId?: string | null;
  communicationId: string;
}): Promise<boolean> {
  try {
    await prisma.outlookImportedGraphMessage.create({
      data: {
        tenantId: payload.tenantId,
        graphMessageId: payload.graphMessageId,
        internetMessageId: payload.internetMessageId?.trim() || null,
        communicationId: payload.communicationId
      }
    });
    return true;
  } catch (caught) {
    if (caught instanceof Prisma.PrismaClientKnownRequestError && caught.code === "P2002") {
      return false;
    }
    throw caught;
  }
}

export async function getOutlookDeltaCursor(msUserSub: string, mailboxFolder: string) {
  return prisma.outlookSyncCursor.findUnique({
    where: {
      msUserSub_mailboxFolder: { msUserSub, mailboxFolder }
    }
  });
}

export async function saveOutlookDeltaCursor(msUserSub: string, mailboxFolder: string, deltaLink: string | null) {
  await prisma.outlookSyncCursor.upsert({
    where: {
      msUserSub_mailboxFolder: { msUserSub, mailboxFolder }
    },
    create: {
      msUserSub,
      mailboxFolder,
      deltaLink
    },
    update: {
      deltaLink
    }
  });
}

export async function deleteOutlookDeltaCursor(msUserSub: string, mailboxFolder: string): Promise<void> {
  await prisma.outlookSyncCursor.deleteMany({
    where: {
      msUserSub,
      mailboxFolder
    }
  });
}
