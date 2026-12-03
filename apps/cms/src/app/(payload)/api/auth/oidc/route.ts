import { NextResponse } from "next/server";

import { getOIDCConfig } from "@/lib/auth/oidc/config";
import { getDiscovery } from "@/lib/auth/oidc/discovery";
import { generatePKCE } from "@/lib/auth/oidc/pkce";

export async function GET() {
  const config = getOIDCConfig();
  if (!config) {
    return NextResponse.json({ error: "Single sign-on is not configured" }, { status: 404 });
  }

  try {
    const discovery = await getDiscovery(config.issuer);
    const state = crypto.randomUUID();

    const params: Record<string, string> = {
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: "code",
      scope: config.scopes,
      state,
    };

    let codeVerifier: string | undefined;
    if (config.usePkce) {
      const pkce = await generatePKCE();
      params.code_challenge = pkce.codeChallenge;
      params.code_challenge_method = "S256";
      ({ codeVerifier } = pkce);
    }

    const authUrl = `${discovery.authorization_endpoint}?${new URLSearchParams(params).toString()}`;
    const response = NextResponse.redirect(authUrl);

    const isSecure = process.env.NODE_ENV === "production";
    response.cookies.set("oidc_state", state, {
      httpOnly: true,
      maxAge: 600,
      path: "/",
      sameSite: "lax",
      secure: isSecure,
    });
    if (codeVerifier) {
      response.cookies.set("oidc_code_verifier", codeVerifier, {
        httpOnly: true,
        maxAge: 600,
        path: "/",
        sameSite: "lax",
        secure: isSecure,
      });
    }

    return response;
  } catch (error) {
    console.error("OIDC start error:", error);
    return NextResponse.json({ error: "Single sign-on is unavailable" }, { status: 502 });
  }
}
