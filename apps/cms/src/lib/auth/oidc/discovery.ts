import { safeFetch } from "@focus-reactive/payload-plugin-guard";

export interface OIDCDiscovery {
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint?: string;
  jwks_uri: string;
  issuer: string;
}

const cache = new Map<string, { doc: OIDCDiscovery; expiresAt: number }>();
const TTL_MS = 60 * 60 * 1000;

export async function getDiscovery(issuer: string): Promise<OIDCDiscovery> {
  const cached = cache.get(issuer);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.doc;
  }

  const res = await safeFetch(`${issuer}/.well-known/openid-configuration`, {
    allowedHosts: [new URL(issuer).hostname],
  });
  if (!res.ok) {
    throw new Error(`OIDC discovery failed: ${res.status} ${res.statusText}`);
  }
  const doc = (await res.json()) as OIDCDiscovery;
  if (!doc.authorization_endpoint || !doc.token_endpoint || !doc.jwks_uri) {
    throw new Error("Invalid OIDC discovery: missing required endpoints");
  }
  cache.set(issuer, { doc, expiresAt: Date.now() + TTL_MS });
  return doc;
}

/** The provider's own discovery document, fetched from the configured issuer, names the hosts it serves from. */
export const providerHosts = (issuer: string, doc: OIDCDiscovery): string[] =>
  [issuer, doc.token_endpoint, doc.userinfo_endpoint, doc.jwks_uri]
    .filter((url) => url !== undefined)
    .map((url) => new URL(url).hostname);
