import { cookies, headers } from "next/headers";
import { getToken } from "next-auth/jwt";

export async function getMicrosoftGraphAccessToken(): Promise<string | null> {
  const secret = process.env.NEXTAUTH_SECRET;

  if (!secret) {
    return null;
  }

  const cookieStore = await cookies();
  const headerList = await headers();

  const token = await getToken({
    req: {
      headers: headerList,
      cookies: Object.fromEntries(cookieStore.getAll().map((cookie) => [cookie.name, cookie.value]))
    } as unknown as import("next").NextApiRequest,
    secret
  });

  const access = token?.accessToken;

  return typeof access === "string" && access.length > 0 ? access : null;
}
