/**
 * Runtime flags for auth and deployment hygiene (no secrets exposed to the client).
 */

const PLACEHOLDER = /^(replace-with|missing-client|missing-secret)/i;

function isPlaceholder(value: string): boolean {
  return PLACEHOLDER.test(value.trim());
}

/** True when Azure AD app credentials look like real values (not .env.example placeholders). */
export function isEntraClientConfigured(): boolean {
  const id = process.env.AZURE_AD_CLIENT_ID?.trim() ?? "";
  const secret = process.env.AZURE_AD_CLIENT_SECRET?.trim() ?? "";

  if (!id || !secret) {
    return false;
  }

  if (isPlaceholder(id) || isPlaceholder(secret)) {
    return false;
  }

  return true;
}

/** Dangerous: only for local dev — instant session without Microsoft. No Graph token. */
export function isDevInsecureAuthEnabled(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.AUTH_DEV_INSECURE === "true";
}

export type PublicAuthReadiness = {
  entraConfigured: boolean;
  /** One-click dev sign-in (development only). */
  devInsecureAuth: boolean;
  /** Either Entra is configured, or dev insecure auth is on. */
  oauthUiAvailable: boolean;
  /** Entra configured — Microsoft Graph mail APIs can work after sign-in. */
  microsoftGraphCapable: boolean;
};

export function getPublicAuthReadiness(): PublicAuthReadiness {
  const entraConfigured = isEntraClientConfigured();
  const devInsecureAuth = isDevInsecureAuthEnabled();

  return {
    entraConfigured,
    devInsecureAuth,
    oauthUiAvailable: entraConfigured || devInsecureAuth,
    microsoftGraphCapable: entraConfigured
  };
}

export function isNextAuthSecretConfigured(): boolean {
  return Boolean(process.env.NEXTAUTH_SECRET?.trim());
}
