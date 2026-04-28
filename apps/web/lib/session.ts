import { cookies } from "next/headers";

export const SESSION_COOKIE = "nexusref_uid";

const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export async function resolveActingUserId(_request: Request, explicit?: string | null): Promise<string> {
  const trimmed = explicit?.trim();

  if (trimmed) {
    return trimmed;
  }

  const jar = await cookies();

  return jar.get(SESSION_COOKIE)?.value?.trim() ?? "";
}

export async function setActingUserCookie(userId: string): Promise<void> {
  const jar = await cookies();

  jar.set(SESSION_COOKIE, userId, {
    httpOnly: true,
    maxAge: MAX_AGE_SECONDS,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production"
  });
}

export async function clearActingUserCookie(): Promise<void> {
  const jar = await cookies();

  jar.delete(SESSION_COOKIE);
}
