import type { NextAuthOptions } from "next-auth";
import AzureADProvider from "next-auth/providers/azure-ad";

const clientId = process.env.AZURE_AD_CLIENT_ID || "missing-client-id";
const clientSecret = process.env.AZURE_AD_CLIENT_SECRET || "missing-client-secret";
const tenantId = process.env.AZURE_AD_TENANT_ID || "common";

export const authOptions: NextAuthOptions = {
  providers: [
    AzureADProvider({
      id: "microsoft-entra-id",
      name: "Microsoft Entra ID",
      clientId,
      clientSecret,
      tenantId,
      authorization: {
        params: {
          scope: "openid profile email offline_access User.Read Mail.Read Mail.Send"
        }
      }
    })
  ],
  callbacks: {
    async jwt({ token, account }) {
      if (account?.access_token) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token;
        token.expiresAt = account.expires_at;
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? session.user.email ?? "";
      }

      return session;
    }
  },
  secret: process.env.NEXTAUTH_SECRET
};
