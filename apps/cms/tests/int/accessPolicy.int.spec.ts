// @vitest-environment node
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { census } from "@focus-reactive/payload-plugin-guard";
import type { Migration, Payload, SanitizedConfig } from "payload";
import { Client, type Pool } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { MAX_SITE_READ_DEPTH } from "@/lib/constants/siteReadDepth";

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
  {
    as,
    authorization,
    body,
    method = "GET",
  }: { as?: keyof typeof tokens; authorization?: string; body?: unknown; method?: string } = {}
) => {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (as) headers.set("Authorization", `JWT ${tokens[as]}`);
  if (authorization) headers.set("Authorization", authorization);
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

const noParams = { params: Promise.resolve({}) };

const siteSearch = async (query: string, authorization?: string) => {
  const { GET } = await import("@/app/(payload)/api/site-search/route");
  const response = await GET(
    new Request(`${SERVER}/api/site-search?${query}`, {
      headers: authorization ? { authorization } : {},
    }),
    noParams
  );
  return { body: (await response.json().catch(() => null)) as unknown, status: response.status };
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

const SITE_COLLECTIONS = [
  "page",
  "posts",
  "categories",
  "authors",
  "testimonials",
  "header",
  "footer",
  "globalBlock",
  "redirects",
] as const;

const adminPanelRequest = async (role?: keyof typeof tokens) => {
  const { createLocalReq, executeAuthStrategies } = await import("payload");
  const headers = new Headers({
    "sec-fetch-site": "same-origin",
    ...(role && { cookie: `${config.cookiePrefix}-token=${tokens[role]}` }),
  });
  const { user } = await executeAuthStrategies({ canSetHeaders: false, headers, payload });
  return await createLocalReq({ req: { headers, host: "localhost:3333", user } }, payload);
};

const readOutcome = async (read: Promise<unknown>) => {
  try {
    await read;
    return "allowed";
  } catch (error) {
    return (error as { status?: number }).status === 403 ? "refused" : String(error);
  }
};

const restOutcome = async (path: string, role?: keyof typeof tokens) =>
  (await request(path, { as: role })).status === 200 ? "allowed" : "refused";

describe("admin panel reads of the CMS template", () => {
  let redirectId: number;

  beforeAll(async () => {
    await publishPage("admin-panel-page");
    redirectId = (
      await payload.create({
        collection: "redirects",
        data: {
          from: "/old-path",
          isActive: true,
          to: { type: "custom", url: "/new-path" },
          type: "308",
        },
      })
    ).id;
  });

  it("refuses the editor in the admin list, document and navigation exactly where REST refuses", async () => {
    const { getAccessResults } = await import("payload");
    const req = await adminPanelRequest("editor");
    expect(req.user).toMatchObject({ email: "editor@example.com" });
    const permissions = await getAccessResults({ req });

    for (const collection of SITE_COLLECTIONS) {
      const rest = await restOutcome(`/${collection}`, "editor");
      const list = await readOutcome(
        payload.find({
          collection,
          depth: 0,
          draft: true,
          fallbackLocale: false,
          includeLockStatus: true,
          locale: req.locale,
          overrideAccess: false,
          req,
          user: req.user,
        })
      );
      expect({
        collection,
        list,
        nav: Boolean(permissions.collections?.[collection]?.read),
      }).toEqual({ collection, list: rest, nav: rest === "allowed" });
    }
    expect(await restOutcome("/redirects", "editor")).toBe("refused");

    const { transactionID: _transactionID, ...rest } = req;
    expect(
      await readOutcome(
        payload.findByID({
          collection: "redirects",
          depth: 0,
          draft: true,
          fallbackLocale: false,
          id: redirectId,
          overrideAccess: false,
          req: { ...rest },
          user: req.user,
        })
      )
    ).toBe("refused");
    expect(
      await readOutcome(
        payload.findGlobal({
          depth: 0,
          draft: true,
          overrideAccess: false,
          req: { ...rest },
          slug: "site-settings",
          user: req.user,
        })
      )
    ).toBe(await restOutcome("/globals/site-settings", "editor"));
  });

  it("refuses every site collection to an admin panel request without a user, as REST does", async () => {
    const req = await adminPanelRequest();

    for (const collection of SITE_COLLECTIONS) {
      expect(await restOutcome(`/${collection}`), collection).toBe("refused");
      expect(
        await readOutcome(payload.find({ collection, overrideAccess: false, req, user: null })),
        collection
      ).toBe("refused");
    }
    expect(
      await readOutcome(payload.findGlobal({ overrideAccess: false, req, slug: "site-settings" }))
    ).toBe("refused");
  });

  it("still lets the site's own render read published content and redirects", async () => {
    const { getPageBySlug, getRedirects, getSite, getSiteSettings } = await import("@/dal");

    expect((await getPageBySlug(["admin-panel-page"], "en"))?.title).toBe("admin-panel-page");
    expect((await getRedirects("en")).map(({ from }) => from)).toContain("/old-path");
    expect(await getSiteSettings({ locale: "en" })).toBeTruthy();
    const site = await getSite();
    expect((await site.count({ collection: "redirects" })).totalDocs).toBeGreaterThan(0);
  });
});

describe("the API key of a site client", () => {
  const key = randomUUID();
  const authorization = `site-clients API-Key ${key}`;
  const alerts = () =>
    vi
      .mocked(console.error)
      .mock.calls.map(([line]) => line as unknown)
      .filter(
        (line): line is string => typeof line === "string" && line.includes("api-key-refused")
      )
      .map((line) => JSON.parse(line) as Record<string, unknown>);
  let liveId: number;

  beforeAll(async () => {
    await payload.create({
      collection: "site-clients",
      data: { apiKey: key, enableAPIKey: true, name: "integration" },
    });
    liveId = (await publishPage("key-live")).id;
    const withDraft = await publishPage("key-live-with-draft");
    await payload.update({
      collection: "page",
      data: { title: "key-unpublished-change" },
      draft: true,
      id: withDraft.id,
    });
    await payload.create({
      collection: "page",
      data: { slug: "key-draft", title: "key-draft" },
      draft: true,
    });
  });

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const titles = async (path: string) => {
    const { body, status } = await request(path, { authorization });
    expect(status, path).toBe(200);
    return (body.docs as { title: string }[]).map(({ title }) => title);
  };

  it("reads what the site reads: published content, redirects and the site settings", async () => {
    for (const collection of SITE_COLLECTIONS) {
      expect((await request(`/${collection}`, { authorization })).status, collection).toBe(200);
    }
    expect((await request("/globals/site-settings", { authorization })).status).toBe(200);

    const read = await titles("/page?where[slug][like]=key-&limit=100");
    expect(read.toSorted()).toEqual(["key-live", "key-live-with-draft"]);
    expect(alerts()).toEqual([]);
  });

  it("reads as deep as a page render and is refused, with an alert, one level deeper", async () => {
    const read = async (depth: number) =>
      (await request(`/page/${liveId}?depth=${depth}`, { authorization })).status;

    expect(await read(MAX_SITE_READ_DEPTH)).toBe(200);
    expect(alerts()).toEqual([]);

    expect(await read(MAX_SITE_READ_DEPTH + 1)).toBe(403);
    expect(alerts()).toMatchObject([{ reason: "policy" }]);
  });

  it("gets no draft and no unpublished change when it asks for drafts", async () => {
    const read = await titles("/page?where[slug][like]=key-&limit=100&draft=true");

    expect(read).not.toContain("key-draft");
    expect(read).not.toContain("key-unpublished-change");
  });

  it("is refused without the key, with a wrong key and under another collection's name", async () => {
    for (const header of [
      undefined,
      "site-clients API-Key not-the-key",
      `users API-Key ${key}`,
      `payload-mcp-api-keys API-Key ${key}`,
    ]) {
      expect((await request("/page", { authorization: header })).status, header).toBe(403);
    }
  });

  it("is refused a session: the token Payload refreshes from the key reads nothing", async () => {
    const { body } = await request("/site-clients/refresh-token", {
      authorization,
      body: {},
      method: "POST",
    });
    expect(body.refreshedToken).toEqual(expect.any(String));
    expect(
      (await request("/page", { authorization: `JWT ${body.refreshedToken as string}` })).status
    ).toBe(403);
    expect((await request("/site-clients/me", { authorization })).body?.user ?? null).toBeNull();
  });

  it("is refused everything but the site's reads, and each refusal raises an alert", async () => {
    const refused = [
      ["GET", "/users"],
      ["GET", "/site-clients"],
      ["GET", "/payload-mcp-api-keys"],
      ["GET", "/audit-events"],
      ["GET", "/presets"],
      ["GET", "/page/versions"],
      ["GET", "/globals/site-settings/versions"],
      ["POST", "/page"],
      ["PATCH", `/page/${liveId}`],
      ["DELETE", `/page/${liveId}`],
      ["POST", "/globals/site-settings"],
      ["POST", "/media"],
      ["POST", "/users"],
    ] as const;

    for (const [method, path] of refused) {
      const { status } = await request(path, {
        authorization,
        body: method === "GET" ? undefined : { title: "by the key" },
        method,
      });
      expect(status, `${method} ${path}`).toBe(403);
    }

    expect(alerts().map(({ method, path }) => `${method} ${path}`)).toEqual(
      refused.map(([method, path]) => `${method} /api${path}`)
    );
    expect(alerts()[0]).toMatchObject({
      channel: "api-key",
      principal: "foreign",
      reason: "policy",
      status: 403,
    });
    expect((await payload.findByID({ collection: "page", id: liveId })).title).toBe("key-live");
  });

  it("searches for the site: only documents it may read, and nothing without the key", async () => {
    const { docs: drafts } = await payload.find({
      collection: "page",
      depth: 0,
      limit: 100,
      where: { _status: { equals: "draft" } },
    });
    const draftIds = new Set(drafts.map(({ id }) => String(id)));

    const documents = await siteSearch("kind=documents&locale=en&q=key", authorization);
    expect(documents.status).toBe(200);
    const ranked = documents.body as { collection: string; documentId: string }[];
    expect(ranked.length).toBeGreaterThan(0);
    expect(ranked.filter((item) => draftIds.has(item.documentId))).toEqual([]);

    const posts = await siteSearch("kind=posts&locale=en&q=key&limit=5", authorization);
    expect(posts.status).toBe(200);
    expect(posts.body).toMatchObject({ ids: expect.any(Array), total: expect.any(Number) });
    expect(alerts()).toEqual([]);

    for (const refused of [undefined, "site-clients API-Key wrong-key", `users API-Key ${key}`]) {
      expect((await siteSearch("kind=documents&locale=en&q=key", refused)).status).toBe(401);
    }
    for (const role of ["admin", "editor"] as const) {
      const staff = await siteSearch("kind=documents&locale=en&q=key", `JWT ${tokens[role]}`);
      expect(staff.status, role).toBe(403);
    }
  });

  it("refuses a search that is malformed or asks for too much", async () => {
    for (const query of [
      "locale=en&q=key",
      "kind=users&locale=en&q=key",
      "kind=documents&locale=en",
      "kind=documents&locale=en&q=%20",
      "kind=documents&locale=xx&q=key",
      "kind=posts&locale=en&q=key&limit=51",
      "kind=posts&locale=en&q=key&limit=-1",
      "kind=posts&locale=en&q=key&limit=1e1",
      "kind=posts&locale=en&q=key&offset=10001",
      `kind=posts&locale=en&q=key&category=${"c".repeat(101)}`,
    ]) {
      expect((await siteSearch(query, authorization)).status, query).toBe(400);
    }
  });

  it("is refused by the plugin endpoints", async () => {
    for (const [method, path] of ADMIN_ONLY_PLUGIN_ENDPOINTS) {
      const { status } = await request(path, {
        authorization,
        body: method === "GET" ? undefined : {},
        method,
      });
      expect(status, `${method} ${path}`).toBe(403);
    }
  });

  it("raises no alert for a refusal that carries no API key", async () => {
    expect((await request("/users")).status).toBe(403);
    expect((await request("/users", { as: "editor", body: {}, method: "POST" })).status).toBe(403);

    expect(alerts()).toEqual([]);
  });
});

describe("the site's reads over HTTP", () => {
  const key = randomUUID();
  const requested: string[] = [];
  let server: Server;
  let logged: ReturnType<typeof vi.spyOn>;
  let editor: Awaited<ReturnType<Payload["find"]>>["docs"][number];

  const both = async <T>(read: () => Promise<T>) => {
    vi.stubEnv("SITE_READS_OVER_HTTP", "false");
    const local = await read();
    const before = requested.length;
    vi.stubEnv("SITE_READS_OVER_HTTP", "true");
    const remote = await read();
    return { local: structuredClone(local), remote, requests: requested.length - before };
  };

  beforeAll(async () => {
    server = createServer(async (incoming, outgoing) => {
      requested.push(incoming.url ?? "");
      const request = new Request(`${SERVER}${incoming.url}`, {
        headers: incoming.headers as Record<string, string>,
      });
      const response = incoming.url?.startsWith("/api/site-search")
        ? await (await import("@/app/(payload)/api/site-search/route")).GET(request, noParams)
        : await handleEndpoints({ config, request });
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(await response.text());
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    vi.stubEnv("CMS_SERVER_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    vi.stubEnv("SITE_CLIENT_API_KEY", key);
    logged = vi.spyOn(console, "info").mockImplementation(() => undefined);

    await payload.create({
      collection: "site-clients",
      data: { apiKey: key, enableAPIKey: true, name: "http reads" },
    });
    await payload.create({ collection: "categories", data: { slug: "news", title: "News" } });
    await publishPage("http-live");
    const changed = await publishPage("http-changed");
    await payload.update({
      collection: "page",
      data: { title: "http-unpublished-change" },
      draft: true,
      id: changed.id,
    });
    await payload.create({
      collection: "page",
      data: { slug: "http-draft", title: "http-draft" },
      draft: true,
    });
    [editor] = (
      await payload.find({
        collection: "users",
        limit: 1,
        where: { email: { equals: "editor@example.com" } },
      })
    ).docs;
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    await new Promise((resolve) => server.close(resolve));
  });

  it("gives the data layer the same answers as the Local API", async () => {
    const { getPageBySlug, getPosts, getRedirects, getSite, getSiteSettings, searchPosts } =
      await import("@/dal");
    const { search } = await import("@/lib/search/search");
    requestHeaders.current = new Headers({ "x-forwarded-for": "198.51.100.2" });
    const reads: [string, () => Promise<unknown>][] = [
      ["a published page", () => getPageBySlug(["http-live"], "en")],
      ["a page with an unpublished change", () => getPageBySlug(["http-changed"], "en")],
      ["a draft page", () => getPageBySlug(["http-draft"], "en")],
      ["a page that does not exist", () => getPageBySlug(["http-missing"], "en")],
      ["the posts list", () => getPosts({ locale: "en" })],
      ["the redirects", () => getRedirects("en")],
      ["the site settings", () => getSiteSettings({ locale: "es" })],
      ["a search of the blog", () => searchPosts({ locale: "en", query: "http" })],
      ["a search of the site", () => search({ locale: "en", query: "http" })],
      [
        "the categories",
        async () =>
          (await getSite()).find({
            collection: "categories",
            depth: 0,
            limit: 100,
            locale: "en",
            select: { slug: true, title: true },
            sort: "title",
          }),
      ],
    ];

    for (const [name, read] of reads) {
      const { local, remote, requests } = await both(read);
      expect(remote, name).toEqual(local);
      expect(requests, name).toBeGreaterThan(0);
    }
    expect((await getPageBySlug(["http-changed"], "en"))?.title).toBe("http-changed");
    expect(await getPageBySlug(["http-draft"], "en")).toBeNull();
  });

  it("logs how long each read over HTTP took", async () => {
    const { getRedirects } = await import("@/dal");
    logged.mockClear();

    await getRedirects("en");

    expect(logged.mock.calls).toEqual([
      [expect.stringMatching(/^\[site-read\] find redirects 200 \d+ms$/u)],
    ]);
  });

  it("keeps an editor's draft read on the Local API", async () => {
    const { getSite } = await import("@/dal");
    const before = requested.length;

    const { docs } = await (
      await getSite()
    ).find({
      collection: "page",
      context: { visualEditing: true },
      draft: true,
      user: { ...editor, collection: "users" },
      where: { slug: { equals: "http-changed" } },
    });

    expect(docs.map(({ title }) => title)).toEqual(["http-unpublished-change"]);
    expect(requested.length).toBe(before);
  });

  it("is refused when the key is wrong, instead of reading as an anonymous visitor", async () => {
    vi.resetModules();
    vi.stubEnv("SITE_CLIENT_API_KEY", "not-the-key");
    const { getRedirects } = await import("@/dal");

    await expect(getRedirects("en")).rejects.toMatchObject({ status: 403 });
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
