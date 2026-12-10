import { getOIDCConfig } from "./config";

export type LoginProviderId = "google" | "microsoft" | "oidc";

export interface LoginProvider {
  id: LoginProviderId;
  name: string;
  connected: boolean;
}

const ISSUER_HOSTS: Record<string, LoginProviderId> = {
  "accounts.google.com": "google",
  "login.microsoftonline.com": "microsoft",
};

const PLACEHOLDER_IDS = ["google", "microsoft"] as const;

const nameOf = (id: LoginProviderId): string => {
  if (id === "google") return "Google";
  if (id === "microsoft") return "Microsoft";
  return process.env.NEXT_PUBLIC_OIDC_PROVIDER_NAME || "SSO";
};

export function getLoginProviders(): LoginProvider[] {
  const oidc = getOIDCConfig();
  const connectedId = oidc ? (ISSUER_HOSTS[new URL(oidc.issuer).host] ?? "oidc") : null;
  const showPlaceholders = process.env.SSO_SHOW_UNCONNECTED_PROVIDERS === "true";

  const ids: LoginProviderId[] = [
    ...(connectedId ? [connectedId] : []),
    ...(showPlaceholders ? PLACEHOLDER_IDS.filter((id) => id !== connectedId) : []),
  ];

  return ids.map((id) => ({ connected: id === connectedId, id, name: nameOf(id) }));
}
