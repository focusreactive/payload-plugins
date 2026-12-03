import { getPayload, handleEndpoints, type Migration, type Payload } from "payload";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";

import { migrations } from "../migrations";
import type { Post, User } from "../payload-types";

const draftMode = vi.hoisted(() => ({ disable: vi.fn(), enable: vi.fn() }));

vi.mock("next/headers", () => ({ draftMode: async () => draftMode }));

const PASSWORD = "access-test-password";
const MCP_KEY = "access-test-mcp-key";

let payload: Payload;
const posts: Record<"published" | "draft", Post> = {} as never;
const auth: Record<"admin" | "editor" | "noRole", Record<string, string>> = {} as never;
let editorId: number;

const request = (path: string, init: RequestInit = {}) =>
  handleEndpoints({
    config: payload.config,
    request: new Request(`http://localhost/api${path}`, init),
  });

const json = (body: unknown, headers: Record<string, string> = {}, method = "POST") => ({
  method,
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

const signIn = async (email: string) => {
  const response = await request("/users/login", json({ email, password: PASSWORD }));
  const { token } = (await response.json()) as { token: string };
  return { authorization: `JWT ${token}` };
};

const createUser = (email: string, data: Partial<User>) =>
  payload.create({
    collection: "users",
    data: { email, password: PASSWORD, ...data },
    overrideAccess: true,
  });

const createPost = (slug: string, status: "draft" | "published") =>
  payload.create({
    collection: "posts",
    data: { title: slug, slug, _status: status },
    draft: status === "draft",
    overrideAccess: true,
  });

const callMcp = (key: string) =>
  request("/mcp", {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  });

beforeAll(async () => {
  Object.assign(process.env, {
    DATABASE_URL: inject("databaseUrl"),
    MCP_API_KEY: MCP_KEY,
    OPENAI_API_KEY: "sk-access-test-not-a-key",
    OPENAI_BASE_URL: "http://127.0.0.1:9/v1",
    PAYLOAD_SECRET: "access-test",
  });
  const { default: demoConfig } = await import("../payload.config");
  const config = await demoConfig;
  config.typescript = { ...config.typescript, autoGenerate: false };
  payload = await getPayload({ config });
  // Payload types a migration's arguments as unknown, so the generated, typed migrations need widening.
  await payload.db.migrate({ migrations: migrations as unknown as Migration[] });

  posts.published = await createPost("published-post", "published");
  posts.draft = await createPost("draft-post", "draft");
  await payload.updateGlobal({
    slug: "site-settings",
    data: { siteName: "Published name", _status: "published" },
    overrideAccess: true,
  });
  await payload.updateGlobal({
    slug: "site-settings",
    data: { siteName: "Draft name" },
    draft: true,
    overrideAccess: true,
  });

  const admin = await createUser("admin@demo.test", { roles: ["admin"] });
  editorId = (await createUser("editor@demo.test", { roles: ["editor"] })).id;
  await createUser("norole@demo.test", {});
  await payload.create({
    collection: "payload-mcp-api-keys",
    data: {
      apiKey: MCP_KEY,
      enableAPIKey: true,
      label: "test",
      posts: { find: true },
      user: admin.id,
    },
    overrideAccess: true,
  });

  auth.admin = await signIn("admin@demo.test");
  auth.editor = await signIn("editor@demo.test");
  auth.noRole = await signIn("norole@demo.test");
});

afterAll(async () => {
  await payload?.destroy();
});

describe.each([
  ["anonymous", () => ({})],
  ["a user without a role", () => auth.noRole],
] as const)("%s", (_, headersOf) => {
  it("reads published content only", async () => {
    const list = await request("/posts?draft=true&depth=0", { headers: headersOf() });
    const ids = ((await list.json()) as { docs: Post[] }).docs.map(({ id }) => id);
    expect(ids).toEqual([posts.published.id]);
    expect(
      (await request(`/posts/${posts.draft.id}?draft=true`, { headers: headersOf() })).status
    ).toBe(404);

    const settings = await request("/globals/site-settings?draft=true", { headers: headersOf() });
    expect(((await settings.json()) as { siteName?: string }).siteName).toBe("Published name");
  });

  it("is refused writes, accounts, MCP keys and the content agent", async () => {
    const headers = headersOf();
    expect((await request("/posts", json({ title: "x", slug: "x" }, headers))).status).toBe(403);
    expect(
      (await request(`/posts/${posts.published.id}`, { method: "DELETE", headers })).status
    ).toBe(403);
    expect((await request("/payload-mcp-api-keys", { headers })).status).toBe(403);
    expect([401, 403]).toContain(
      (await request("/content-agent/conversations", { headers })).status
    );
  });
});

describe("an editor", () => {
  it("edits content but cannot delete it or use the content agent", async () => {
    expect((await request("/posts", json({ title: "e", slug: "e" }, auth.editor))).status).toBe(
      201
    );
    const update = json({ excerpt: "edited" }, auth.editor, "PATCH");
    expect((await request(`/posts/${posts.published.id}`, update)).status).toBe(200);
    const remove = { method: "DELETE", headers: auth.editor };
    expect((await request(`/posts/${posts.published.id}`, remove)).status).toBe(403);
    expect((await request("/content-agent/conversations", { headers: auth.editor })).status).toBe(
      403
    );
    expect((await request("/payload-mcp-api-keys", { headers: auth.editor })).status).toBe(403);
  });

  it("cannot grant itself a role", async () => {
    await request(`/users/${editorId}`, json({ roles: ["admin"] }, auth.editor, "PATCH"));
    const editor = await payload.findByID({
      collection: "users",
      id: editorId,
      overrideAccess: true,
    });
    expect(editor.roles).toEqual(["editor"]);
  });
});

describe("an admin", () => {
  it("reaches drafts and the content agent", async () => {
    const draft = await request(`/posts/${posts.draft.id}?draft=true`, { headers: auth.admin });
    expect(draft.status).toBe(200);
    expect((await request("/content-agent/conversations", { headers: auth.admin })).status).toBe(
      200
    );
  });
});

describe("the MCP endpoint", () => {
  it("answers a valid key and refuses an unknown one", async () => {
    expect((await callMcp(MCP_KEY)).status).toBe(200);
    expect((await callMcp("not-a-key")).status).toBe(401);
  });
});

const preview = async (path: string, headers: Record<string, string> = {}) => {
  const { GET } = await import("@/app/(frontend)/next/preview/route");
  return GET(
    new Request(`http://localhost/next/preview?path=${encodeURIComponent(path)}`, { headers })
  );
};

describe("the preview route", () => {
  it("refuses draft mode to anonymous visitors and users without a role", async () => {
    expect((await preview("/posts/draft-post")).status).toBe(401);
    expect((await preview("/posts/draft-post", auth.noRole)).status).toBe(403);
    expect(draftMode.enable).not.toHaveBeenCalled();
  });

  it("starts draft mode for an editor and redirects only within the site", async () => {
    const redirected = await preview("/posts/draft-post", auth.editor).catch(
      (error: { digest?: string }) => error.digest
    );
    expect(redirected).toContain(";/posts/draft-post;");
    expect(draftMode.enable).toHaveBeenCalledTimes(1);
    expect((await preview("/\\evil.example", auth.editor)).status).toBe(400);
  });
});
