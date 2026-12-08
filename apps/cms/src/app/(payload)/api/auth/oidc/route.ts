import config from "@payload-config";
import { GuardError, route } from "@focus-reactive/payload-plugin-guard";
import { NextResponse } from "next/server";

import { getOIDCConfig } from "@/lib/auth/oidc/config";
import { getDiscovery } from "@/lib/auth/oidc/discovery";
import { generatePKCE } from "@/lib/auth/oidc/pkce";

const COOKIE_OPTIONS = {
  httpOnly: true,
  maxAge: 600,
  path: "/",
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
} as const;

export const GET = route({
  config,
  method: "GET",
  kind: "public",
  handler: async () => {
    const oidc = getOIDCConfig();
    if (!oidc) throw new GuardError(404, "Single sign-on is not configured");

    const discovery = await getDiscovery(oidc.issuer);
    const state = crypto.randomUUID();
    const nonce = crypto.randomUUID();
    const params = new URLSearchParams({
      client_id: oidc.clientId,
      nonce,
      redirect_uri: oidc.redirectUri,
      response_type: "code",
      scope: oidc.scopes,
      state,
    });
    const pkce = oidc.usePkce ? await generatePKCE() : undefined;
    if (pkce) {
      params.set("code_challenge", pkce.codeChallenge);
      params.set("code_challenge_method", "S256");
    }

    const response = NextResponse.redirect(`${discovery.authorization_endpoint}?${params}`);
    response.cookies.set("oidc_state", state, COOKIE_OPTIONS);
    response.cookies.set("oidc_nonce", nonce, COOKIE_OPTIONS);
    if (pkce) response.cookies.set("oidc_code_verifier", pkce.codeVerifier, COOKIE_OPTIONS);
    return response;
  },
});
