import { cookies, headers } from "next/headers";
import { getToken } from "next-auth/jwt";

async function resolveMicrosoftJwtInner() {
  const secret = process.env.NEXTAUTH_SECRET;

  if (!secret) {
    return null;
  }

  const cookieStore = await cookies();
  const headerList = await headers();

  return getToken({
    req: {
      headers: headerList,
      cookies: Object.fromEntries(cookieStore.getAll().map((cookie) => [cookie.name, cookie.value]))
    } as unknown as import("next").NextApiRequest,
    secret
  });
}

export async function getMicrosoftGraphAccessToken(): Promise<string | null> {
  const token = await resolveMicrosoftJwtInner();
  const access = token?.accessToken;

  return typeof access === "string" && access.length > 0 ? access : null;
}

/** Microsoft-sign-in JWT `sub` (ties delta cursors per Entra principal). */
export async function getMicrosoftJwtSub(): Promise<string | null> {
  const token = await resolveMicrosoftJwtInner();
  const sub = token?.sub;

  return typeof sub === "string" && sub.trim().length > 0 ? sub : null;
}
