// @vitest-environment node
import { randomUUID } from "node:crypto";

import { census } from "@focus-reactive/payload-plugin-guard";
import type { Migration, Payload, SanitizedConfig } from "payload";
import { Client, type Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const { draftDisable, draftEnable, requestHeaders } = vi.hoisted(() => ({
  draftDisable: vi.fn(),
  draftEnable: vi.fn(),
  requestHeaders: { current: new Headers() },
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ delete: vi.fn(), get: () => undefined }),
  draftMode: async () => ({ disable: draftDisable, enable: draftEnable, isEnabled: false }),
  headers: async () => requestHeaders.current,
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

vi.mock("@/lib/auth/oidc/discovery", () => ({
  getDiscovery: async () => ({
    authorization_endpoint: "https://idp.example.com/authorize",
    issuer: "https://idp.example.com",
    jwks_uri: "https://idp.example.com/jwks",
    token_endpoint: "https://idp.example.com/token",
  }),
  providerHosts: () => ["idp.example.com"],
}));

vi.mock("@/components/shared/RichText/Body", () => ({ RichTextBody: () => null }));

vi.mock("@/lib/search/generateEmbedding", () => ({
  generateEmbedding: async () => Array.from({ length: 1536 }, (_, index) => (index === 0 ? 1 : 0)),
}));

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);
const SERVER = "http://localhost:3333";
const testDatabase = `cms_access_${randomUUID().replaceAll("-", "")}`;

let adminUrl: URL;
let payload: Payload;
let config: SanitizedConfig;
let handleEndpoints: typeof import("payload").handleEndpoints;
const tokens: Record<"admin" | "author" | "editor", string> = { admin: "", author: "", editor: "" };

const localDatabaseUrl = () => {
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(`Refusing to run against a non-local database: ${url.hostname}`);
  }
  return url;
};

const withDatabase = async (run: (client: Client) => Promise<unknown>) => {
  const client = new Client({ connectionString: adminUrl.toString() });
  await client.connect();
  try {
    await run(client);
  } finally {
    await client.end();
  }
};

const request = async (
  path: string,
  { as, body, method = "GET" }: { as?: keyof typeof tokens; body?: unknown; method?: string } = {}
) => {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (as) headers.set("Authorization", `JWT ${tokens[as]}`);
  const response = await handleEndpoints({
    config,
    request: new Request(`${SERVER}/api${path}`, {
      body: body === undefined ? undefined : JSON.stringify(body),
      headers,
      method,
    }),
  });
  return {
    body: (await response.json().catch(() => null)) as Record<string, unknown>,
    status: response.status,
  };
};

const signIn = async (role: keyof typeof tokens) => {
  const email = `${role}@example.com`;
  const password = `local-${role}-password`;
  await payload.create({ collection: "users", data: { email, name: role, password, role } });
  const { body } = await request("/users/login", { body: { email, password }, method: "POST" });
  tokens[role] = body.token as string;
};

beforeAll(async () => {
  adminUrl = localDatabaseUrl();
  await withDatabase((client) => client.query(`CREATE DATABASE ${testDatabase}`));
  const testUrl = new URL(adminUrl);
  testUrl.pathname = `/${testDatabase}`;
  process.env.DATABASE_URL = testUrl.toString();
  process.env.NEXT_PUBLIC_SERVER_URL = SERVER;
  process.env.GA4_MEASUREMENT_ID = "G-TEST0000";
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = "G-TEST0000";
  process.env.GA4_PROPERTY_ID = "000000000";

  ({ handleEndpoints } = await import("payload"));
  config = await (await import("@/payload.config")).default;
  payload = await (await import("payload")).getPayload({ config });
  const { migrations } = await import("@/lib/database/migrations");
  await payload.db.migrate({ migrations: migrations as unknown as Migration[] });

  await signIn("admin");
  await signIn("author");
  await signIn("editor");
}, 120_000);

afterAll(async () => {
  // Payload keeps one pooled connection open for good; the forced drop below ends it on purpose.
  (payload?.db as unknown as { pool?: Pool } | undefined)?.pool?.on("error", () => undefined);
  await withDatabase((client) =>
    client.query(`DROP DATABASE IF EXISTS ${testDatabase} WITH (FORCE)`)
  );
});

const ADMIN_ONLY_PLUGIN_ENDPOINTS = [
  ["POST", "/ab/variants"],
  ["GET", "/audit-log/export"],
  ["DELETE", "/translator/cancel-by-collection"],
] as const;

const publishPage = async (slug: string) => {
  const { id } = await payload.create({
    collection: "page",
    data: { blocks: [{ blockType: "rawHtml", html: `<p>${slug}</p>` }], slug, title: slug },
    draft: true,
  });
  return payload.update({ collection: "page", data: { _status: "published" }, id });
};

describe("access policy of the CMS template", () => {
  it("boots with every endpoint either core, made by the guard, or listed with a reason", () => {
    const unregistered = census(payload)
      .endpoints.filter((endpoint) => endpoint.origin === "unregistered")
      .map(({ method, path }) => `${method} ${path}`);
    expect(unregistered.toSorted()).toEqual(["GET /mcp", "POST /mcp"]);
  });

  it("refuses an anonymous caller on every plugin endpoint", async () => {
    const pluginEndpoints = census(payload).endpoints.filter(
      (endpoint) => endpoint.origin === "guard"
    );
    expect(pluginEndpoints.length).toBeGreaterThan(20);

    for (const { method, path } of pluginEndpoints) {
      const { status } = await request(path.replaceAll(/:[a-z_]+/gu, "1"), {
        body: method === "GET" ? undefined : {},
        method,
      });
      expect([401, 403], `${method} ${path}`).toContain(status);
    }
  });

  it("refuses the lowest role on the admin-only plugin actions", async () => {
    for (const [method, path] of ADMIN_ONLY_PLUGIN_ENDPOINTS) {
      const { status } = await request(path, {
        as: "editor",
        body: method === "GET" ? undefined : {},
        method,
      });
      expect(status, `${method} ${path}`).toBe(403);
    }
  });

  it("refuses user management to anonymous callers and non-admins", async () => {
    expect((await request("/users")).status).toBe(403);
    for (const role of ["editor", "author"] as const) {
      const { status } = await request("/users", {
        as: role,
        body: {
          email: `new-admin-by-${role}@example.com`,
          password: "local-password",
          role: "admin",
        },
        method: "POST",
      });
      expect(status, role).toBe(403);
    }
  });

  it("keeps the role of a lower role that tries to promote itself", async () => {
    const { body: me } = await request("/users/me", { as: "editor" });
    const id = (me.user as { id: number }).id;

    const { body } = await request(`/users/${id}`, {
      as: "editor",
      body: { role: "admin" },
      method: "PATCH",
    });

    expect((body.doc as { role: string }).role).toBe("editor");
    expect((await payload.findByID({ collection: "users", id })).role).toBe("editor");
  });

  it("gives an account created by an admin the lowest role by default", async () => {
    const { body } = await request("/users", {
      as: "admin",
      body: { email: "default-role@example.com", name: "Default", password: "local-password" },
      method: "POST",
    });
    expect((body.doc as { role: string }).role).toBe("editor");
  });

  it("refuses changes to user accounts to an MCP API key, even one of an admin", async () => {
    const userWithRole = async (role: keyof typeof tokens) => {
      const { docs } = await payload.find({
        collection: "users",
        limit: 1,
        where: { email: { equals: `${role}@example.com` } },
      });
      return docs[0]!;
    };
    const admin = await userWithRole("admin");
    const editor = await userWithRole("editor");
    const key = await payload.create({
      collection: "payload-mcp-api-keys",
      data: { label: "users test", user: admin.id },
    });
    const asKey = { ...key, collection: "payload-mcp-api-keys" as const };

    await expect(
      payload.update({
        collection: "users",
        data: { name: "Changed by a key" },
        id: editor.id,
        overrideAccess: false,
        user: asKey,
      })
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      payload.delete({ collection: "users", id: editor.id, overrideAccess: false, user: asKey })
    ).rejects.toMatchObject({ status: 403 });
    expect((await payload.findByID({ collection: "users", id: editor.id })).name).toBe("editor");
  });

  it("does not return an unpublished page to an anonymous search", async () => {
    const published = await publishPage("search-published");
    const unpublished = await publishPage("search-unpublished");
    await payload.update({ collection: "page", data: { _status: "draft" }, id: unpublished.id });
    requestHeaders.current = new Headers({ "x-forwarded-for": "198.51.100.1" });

    const { search } = await import("@/lib/search/search");
    const result = await search({ locale: "en", query: "search" });

    expect(result.success).toBe(true);
    const ids = result.success
      ? result.data.flatMap((group) => group.items.map((item) => item.documentId))
      : [];
    expect(ids).toContain(String(published.id));
    expect(ids).not.toContain(String(unpublished.id));
  });
});

const bearer = (role: keyof typeof tokens) => ({ Authorization: `JWT ${tokens[role]}` });

const routeRequest = (path: string, headers: Record<string, string> = {}) =>
  new Request(`${SERVER}${path}`, { headers });

const redirectOf = (outcome: Promise<unknown>) =>
  outcome
    .then(() => null)
    .catch((error: { digest?: string }) => error.digest?.split(";")[2] ?? null);

describe("route handlers and server actions of the CMS template", () => {
  it("refuses the preview route to an anonymous caller before draft mode starts", async () => {
    const { GET } = await import("@/app/(frontend)/next/preview/route");

    const response = await GET(routeRequest("/next/preview?path=/en"));

    expect(response.status).toBe(401);
    expect(draftEnable).not.toHaveBeenCalled();
  });

  it("starts draft mode for staff and redirects only within the site", async () => {
    const { GET } = await import("@/app/(frontend)/next/preview/route");

    expect(
      await redirectOf(GET(routeRequest("/next/preview?path=/en/about", bearer("editor"))))
    ).toBe("/en/about");
    expect(draftEnable).toHaveBeenCalledTimes(1);

    const offSite = await GET(routeRequest("/next/preview?path=//evil.example", bearer("editor")));
    expect(offSite.status).toBe(400);
    expect(draftEnable).toHaveBeenCalledTimes(1);
  });

  it("leaves draft mode for anyone and never redirects off the site", async () => {
    const { GET } = await import("@/app/(frontend)/next/exit-preview/route");

    expect(await redirectOf(GET(routeRequest("/next/exit-preview?path=/en/about")))).toBe(
      "/en/about"
    );
    expect(await redirectOf(GET(routeRequest("/next/exit-preview?path=/%5Cevil.example")))).toBe(
      "/"
    );
    expect(draftDisable).toHaveBeenCalledTimes(2);
  });

  it("answers single sign-on as not configured while the provider is unset", async () => {
    delete process.env.OIDC_ISSUER;
    const { GET } = await import("@/app/(payload)/api/auth/oidc/route");

    expect((await GET(routeRequest("/api/auth/oidc"))).status).toBe(404);
  });

  it("starts single sign-on with a redirect to the provider and the state cookies", async () => {
    vi.stubEnv("OIDC_ISSUER", "https://idp.example.com");
    vi.stubEnv("OIDC_CLIENT_ID", "client");
    vi.stubEnv("OIDC_CLIENT_SECRET", "not-a-real-secret");
    vi.stubEnv("OIDC_ALLOWED_EMAIL_DOMAINS", "example.com");
    vi.stubEnv("OIDC_USE_PKCE", "true");
    const { GET } = await import("@/app/(payload)/api/auth/oidc/route");

    const response = await GET(routeRequest("/api/auth/oidc"));
    vi.unstubAllEnvs();

    expect(response.status).toBe(307);
    const location = new URL(response.headers.get("location") ?? "");
    expect(`${location.origin}${location.pathname}`).toBe("https://idp.example.com/authorize");
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    const cookies = response.headers.getSetCookie().map((cookie) => cookie.split("=")[0]);
    expect(cookies.toSorted()).toEqual(["oidc_code_verifier", "oidc_state"]);
  });

  it("sends a refused or failed sign-in back to the login page", async () => {
    const { GET } = await import("@/app/(payload)/api/auth/oidc/callback/route");

    const response = await GET(routeRequest("/api/auth/oidc/callback?error=access_denied"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(`${SERVER}/admin/login?error=sso`);
  });

  it("provisions single sign-on accounts only for verified, allow-listed emails, never as admin", async () => {
    const { claimsOf } = await import("@/lib/auth/oidc/claims");
    const { getOIDCConfig, isAllowedEmail } = await import("@/lib/auth/oidc/config");
    const { findOrCreateSsoUser } = await import("@/lib/auth/utils/user");
    const { createLocalReq } = await import("payload");

    expect(claimsOf({ email: "a@example.com" }).emailVerified).toBe(false);
    expect(claimsOf({ email: "a@example.com", email_verified: "false" }).emailVerified).toBe(false);

    try {
      vi.stubEnv("OIDC_ISSUER", "https://idp.example.com");
      vi.stubEnv("OIDC_CLIENT_ID", "client");
      vi.stubEnv("OIDC_CLIENT_SECRET", "not-a-real-secret");
      vi.stubEnv("OIDC_ALLOWED_EMAILS", "");
      vi.stubEnv("OIDC_ALLOWED_EMAIL_DOMAINS", "");
      expect(getOIDCConfig()).toBeNull();

      vi.stubEnv("OIDC_ALLOWED_EMAIL_DOMAINS", "example.com");
      vi.stubEnv("OIDC_DEFAULT_ROLE", "admin");
      expect(getOIDCConfig()).toBeNull();

      vi.stubEnv("OIDC_DEFAULT_ROLE", "");
      const oidc = getOIDCConfig()!;
      expect(oidc.defaultRole).toBe("editor");
      expect(isAllowedEmail(oidc, "New@Example.com")).toBe(true);
      expect(isAllowedEmail(oidc, "new@example.com.attacker.test")).toBe(false);
      expect(isAllowedEmail(oidc, "new@other.test")).toBe(false);

      const user = await findOrCreateSsoUser(
        await createLocalReq({}, payload),
        { displayName: "SSO", email: "sso-new@example.com" },
        oidc.defaultRole
      );
      expect(user.role).toBe("editor");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("renders unsaved rich text only for staff, with checked render options", async () => {
    const { renderUnsavedRichText } =
      await import("@/components/shared/RichText/renderUnsavedRichText");
    const call = { options: { locale: "en" }, request: {} };

    requestHeaders.current = new Headers();
    expect(await renderUnsavedRichText(call)).toMatchObject({ ok: false, status: 401 });

    requestHeaders.current = new Headers(bearer("editor"));
    expect(await renderUnsavedRichText(call)).toEqual({ data: null, ok: true });
    expect(await renderUnsavedRichText({ ...call, options: { locale: "xx" } })).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(
      await renderUnsavedRichText({ ...call, request: "x".repeat(2 * 1024 * 1024) })
    ).toMatchObject({ ok: false, status: 413 });
  });
});
