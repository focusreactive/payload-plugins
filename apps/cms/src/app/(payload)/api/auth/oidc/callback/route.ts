import { safeEqual, safeFetch } from "@focus-reactive/payload-plugin-guard";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createLocalReq, getFieldsToSign, jwtSign, type Payload } from "payload";
import { addSessionToUser } from "payload/shared";

import { claimsOf, type OIDCUserClaims } from "@/lib/auth/oidc/claims";
import { getOIDCConfig, isAllowedEmail, type OIDCConfig } from "@/lib/auth/oidc/config";
import { getDiscovery, providerHosts, type OIDCDiscovery } from "@/lib/auth/oidc/discovery";
import { signInOidcUser } from "@/lib/auth/oidc/signInOidcUser";
import { getPayloadClient } from "@/dal";
import { getServerSideURL } from "@/lib/utils/getURL";
import type { User } from "@/payload-types";

const OAUTH_STATE_COOKIE = "oidc_state";
const OAUTH_VERIFIER_COOKIE = "oidc_code_verifier";

const loginPage = (origin: string) => NextResponse.redirect(`${origin}/admin/login?error=sso`);

async function startAdminSession(payload: Payload, user: User, origin: string) {
  const usersCollection = payload.collections.users.config;
  let sid: string | undefined;
  if (usersCollection.auth.useSessions) {
    const session = await addSessionToUser({
      collectionConfig: usersCollection,
      payload,
      req: await createLocalReq({}, payload),
      user: { ...user, collection: "users" },
    });
    ({ sid } = session);
  }

  const tokenExpiration = usersCollection.auth.tokenExpiration ?? 7200;
  const { token } = await jwtSign({
    fieldsToSign: getFieldsToSign({
      collectionConfig: usersCollection,
      email: user.email,
      sid,
      user: { ...user, collection: "users" },
    }),
    secret: payload.secret,
    tokenExpiration,
  });

  const cookieOpts = usersCollection.auth.cookies ?? {};
  const response = NextResponse.redirect(`${origin}/admin`);
  response.cookies.set(`${payload.config.cookiePrefix ?? "payload"}-token`, token, {
    httpOnly: true,
    maxAge: tokenExpiration,
    path: "/",
    sameSite:
      typeof cookieOpts.sameSite === "string"
        ? (cookieOpts.sameSite.toLowerCase() as "lax" | "strict" | "none")
        : cookieOpts.sameSite === true
          ? "strict"
          : "lax",
    secure: cookieOpts.secure ?? process.env.NODE_ENV === "production",
  });
  return response;
}

async function exchangeCode(
  config: OIDCConfig,
  discovery: OIDCDiscovery,
  code: string,
  codeVerifier: string | undefined
): Promise<{ id_token?: string; access_token?: string }> {
  const res = await safeFetch(discovery.token_endpoint, {
    allowedHosts: providerHosts(config.issuer, discovery),
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: config.redirectUri,
      ...(codeVerifier ? { code_verifier: codeVerifier } : {}),
    }),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    method: "POST",
  });
  if (!res.ok) {
    throw new Error(`OIDC token exchange failed: ${res.status}`);
  }
  return (await res.json()) as { id_token?: string; access_token?: string };
}

async function userInfo(
  config: OIDCConfig,
  discovery: OIDCDiscovery,
  accessToken: string
): Promise<OIDCUserClaims> {
  if (!discovery.userinfo_endpoint) {
    throw new Error("The provider has no UserInfo endpoint");
  }
  const res = await safeFetch(discovery.userinfo_endpoint, {
    allowedHosts: providerHosts(config.issuer, discovery),
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`OIDC UserInfo failed: ${res.status}`);
  }
  return claimsOf((await res.json()) as Record<string, unknown>);
}

async function claimsFromTokens(
  config: OIDCConfig,
  discovery: OIDCDiscovery,
  tokens: { id_token?: string; access_token?: string }
): Promise<OIDCUserClaims> {
  if (!tokens.id_token) {
    if (!tokens.access_token) throw new Error("No id_token and no access_token");
    return await userInfo(config, discovery, tokens.access_token);
  }

  const { payload } = await jwtVerify(
    tokens.id_token,
    createRemoteJWKSet(new URL(discovery.jwks_uri)),
    {
      audience: config.clientId,
      issuer: [config.issuer, `${config.issuer}/`],
    }
  );
  const claims = claimsOf(payload);
  if ((claims.email && claims.emailVerified) || !tokens.access_token) return claims;

  const fromUserInfo = await userInfo(config, discovery, tokens.access_token);
  if (fromUserInfo.sub !== claims.sub) {
    throw new Error("UserInfo subject differs from the id_token subject");
  }
  return { ...fromUserInfo, name: claims.name ?? fromUserInfo.name };
}

async function signIn(request: Request, payload: Payload, origin: string): Promise<NextResponse> {
  const config = getOIDCConfig();
  if (!config) throw new Error("OIDC is not configured");

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (url.searchParams.has("error") || !code || !state) {
    throw new Error(`Provider returned ${url.searchParams.get("error") ?? "no code"}`);
  }

  const cookieStore = await cookies();
  const savedState = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
  const codeVerifier = cookieStore.get(OAUTH_VERIFIER_COOKIE)?.value;
  cookieStore.delete({ name: OAUTH_STATE_COOKIE, path: "/" });
  cookieStore.delete({ name: OAUTH_VERIFIER_COOKIE, path: "/" });
  if (!(savedState && safeEqual(state, savedState))) throw new Error("Invalid state");
  if (config.usePkce && !codeVerifier) throw new Error("Missing code_verifier");

  const discovery = await getDiscovery(config.issuer);
  const tokens = await exchangeCode(
    config,
    discovery,
    code,
    config.usePkce ? codeVerifier : undefined
  );
  const claims = await claimsFromTokens(config, discovery, tokens);
  if (!(claims.email && claims.emailVerified && isAllowedEmail(config, claims.email))) {
    throw new Error(`Identity not allowed: ${claims.email ?? "no email"}`);
  }

  const identity = {
    displayName: claims.name ?? claims.email.split("@")[0] ?? claims.email,
    email: claims.email,
  };
  const { user, session } = await signInOidcUser(
    payload,
    identity,
    config.defaultRole,
    (provisioned) => startAdminSession(payload, provisioned, origin),
    request.headers
  );
  payload.logger.info(`User ${user.email} logged in via OIDC SSO`);
  return session;
}

export async function GET(request: Request) {
  const origin = new URL(getServerSideURL()).origin;
  let payload: Payload | undefined;
  try {
    payload = await getPayloadClient();
    return await signIn(request, payload, origin);
  } catch (error) {
    if (payload) payload.logger.warn({ err: error }, "OIDC sign-in refused");
    else console.error("OIDC sign-in failed", error);
    return loginPage(origin);
  }
}
