import { getWorkspaceSnapshot } from "@/lib/workspace-store";
import { clearActingUserCookie, setActingUserCookie } from "@/lib/session";
import { getUserById } from "@nexusref/domain";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);

  const userId =
    body && typeof body === "object" && typeof (body as { userId?: unknown }).userId === "string"
      ? (body as { userId: string }).userId.trim()
      : "";

  if (!userId) {
    return Response.json({ error: "userId is required." }, { status: 400 });
  }

  const snapshot = await getWorkspaceSnapshot();

  if (!getUserById(snapshot, userId)) {
    return Response.json({ error: "Unknown user." }, { status: 400 });
  }

  await setActingUserCookie(userId);

  return Response.json({ ok: true });
}

export async function DELETE() {
  await clearActingUserCookie();

  return Response.json({ ok: true });
}
