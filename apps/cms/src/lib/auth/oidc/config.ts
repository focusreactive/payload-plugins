import { getServerSideURL } from "@/lib/utils/getURL";
import type { User } from "@/payload-types";

export type ProvisionedRole = Exclude<User["role"], "admin">;

const PROVISIONED_ROLES: readonly string[] = [
  "user",
  "author",
  "editor",
] satisfies ProvisionedRole[];

export interface OIDCConfig {
  issuer: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scopes: string;
  usePkce: boolean;
  allowedEmails: readonly string[];
  allowedEmailDomains: readonly string[];
  defaultRole: ProvisionedRole;
}

const listOf = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

const isProvisionedRole = (value: string): value is ProvisionedRole =>
  PROVISIONED_ROLES.includes(value);

/** Null unless a valid issuer URL, the client credentials, the redirect URI and an allow-list of identities are all configured. */
export function getOIDCConfig(): OIDCConfig | null {
  const issuer = process.env.OIDC_ISSUER?.replace(/\/$/u, "");
  const clientId = process.env.OIDC_CLIENT_ID;
  const clientSecret = process.env.OIDC_CLIENT_SECRET;
  const redirectUri =
    process.env.OIDC_REDIRECT_URI || `${new URL(getServerSideURL()).origin}/api/auth/oidc/callback`;
  const allowedEmails = listOf(process.env.OIDC_ALLOWED_EMAILS);
  const allowedEmailDomains = listOf(process.env.OIDC_ALLOWED_EMAIL_DOMAINS);
  const defaultRole = process.env.OIDC_DEFAULT_ROLE || "editor";

  if (
    !(issuer && URL.canParse(issuer) && clientId && clientSecret) ||
    (allowedEmails.length === 0 && allowedEmailDomains.length === 0) ||
    !isProvisionedRole(defaultRole)
  ) {
    return null;
  }

  return {
    allowedEmailDomains,
    allowedEmails,
    clientId,
    clientSecret,
    defaultRole,
    issuer,
    redirectUri,
    scopes: process.env.OIDC_SCOPES || "openid profile email",
    usePkce: process.env.OIDC_USE_PKCE !== "false",
  };
}

export const isAllowedEmail = (config: OIDCConfig, email: string): boolean => {
  const normalized = email.toLowerCase();
  const domain = normalized.split("@").at(-1) ?? "";
  return config.allowedEmails.includes(normalized) || config.allowedEmailDomains.includes(domain);
};
