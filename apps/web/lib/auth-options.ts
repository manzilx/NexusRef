import type { NextAuthOptions } from "next-auth";
import AzureADProvider from "next-auth/providers/azure-ad";
import CredentialsProvider from "next-auth/providers/credentials";
import { isDevInsecureAuthEnabled, isEntraClientConfigured } from "@/lib/server-runtime";

const tenantId = process.env.AZURE_AD_TENANT_ID || "common";

function buildProviders(): NextAuthOptions["providers"] {
  if (isEntraClientConfigured()) {
    const clientId = process.env.AZURE_AD_CLIENT_ID!.trim();
    const clientSecret = process.env.AZURE_AD_CLIENT_SECRET!.trim();

    return [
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
    ];
  }

  if (isDevInsecureAuthEnabled()) {
    return [
      CredentialsProvider({
        id: "dev-insecure",
        name: "Local dev (no Entra)",
        credentials: {},
        authorize() {
          return {
            id: "dev-local-user",
            name: "Local developer",
            email: "dev@nexusref.local"
          };
        }
      })
    ];
  }

  return [
    CredentialsProvider({
      id: "auth-unconfigured",
      name: "Authentication not configured",
      credentials: {},
      async authorize() {
        return null;
      }
    })
  ];
}

export const authOptions: NextAuthOptions = {
  providers: buildProviders(),
  callbacks: {
    async jwt({ token, account, user }) {
      if (account?.access_token) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token;
        token.expiresAt = account.expires_at;
      }

      if (user && !account?.access_token) {
        token.accessToken = undefined;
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
