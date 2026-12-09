import type { SanitizedConfig } from "payload";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { action, gate, GuardError, project, route } from "../../src";
import {
  bootFixture,
  type Booted,
  createUser,
  isEditor,
  login,
  PASSWORD,
} from "../support/fixture";

const API_KEY = "route-api-key-for-tests";
const ROUTE_SECRET = "route-secret-for-tests";

let provideConfig: (config: SanitizedConfig) => void = () => undefined;
const config = new Promise<SanitizedConfig>((resolve) => {
  provideConfig = resolve;
});
let headersOfAction = new Headers();
const headers = () => headersOfAction;

const redirectSignal = Object.assign(new Error("NEXT_REDIRECT"), {
  digest: "NEXT_REDIRECT;replace;/elsewhere;307;",
});

const countPages = route({
  config,
  method: "GET",
  kind: "public",
  handler: async ({ caller, request, params }) => ({
    visible: (await caller.find({ collection: "pages" })).totalDocs,
    query: new URL(request.url).searchParams.get("q"),
    params,
  }),
});

const isCustomer = gate(({ req }) => req.user?.collection === "customers");

const customerOrders = route({
  config,
  method: "GET",
  kind: "gated",
  gate: isCustomer,
  handler: async ({ caller }) => ({
    visible: (await caller.find({ collection: "pages" })).totalDocs,
  }),
});

const customerAction = action({
  config,
  headers,
  name: "customer-action",
  kind: "gated",
  gate: isCustomer,
  input: () => undefined,
  handler: () => "for customers",
});

const renamePage = route({
  config,
  method: "POST",
  kind: "panel",
  gate: isEditor,
  maxBodyBytes: 256,
  input: (raw) => {
    const title = (raw as { title?: unknown } | undefined)?.title;
    if (typeof title !== "string") {
      throw new GuardError(400, "title is required");
    }
    return { title };
  },
  handler: ({ input, principal }) => ({ title: input.title, user: principal.user.id }),
});

const previewInit = route({
  config,
  method: "GET",
  kind: "machine",
  secret: ROUTE_SECRET,
  token: (request) => new URL(request.url).searchParams.get("previewSecret"),
  handler: () => {
    throw redirectSignal;
  },
});

const disabled = route({
  config,
  method: "GET",
  kind: "machine",
  secret: "",
  handler: () => ({ reached: true }),
});

const failing = route({
  config,
  method: "GET",
  kind: "public",
  handler: () => {
    throw new Error("database password is hunter2");
  },
});

const leaking = route({
  config,
  method: "GET",
  kind: "machine",
  secret: ROUTE_SECRET,
  handler: async ({ system }): Promise<unknown> =>
    await system("read pages for a test", ["pages"]).find({ collection: "pages" }),
});

const projected = route({
  config,
  method: "GET",
  kind: "machine",
  secret: ROUTE_SECRET,
  handler: async ({ system }) => {
    const pages = await system("count pages for a test", ["pages"]).find({ collection: "pages" });
    return project(pages, (result) => ({ total: result.totalDocs }));
  },
});

const pageTotal = action({
  config,
  headers,
  name: "page-total",
  kind: "public",
  input: () => undefined,
  handler: async ({ system }) => {
    const pages = await system("count every page for a public total", ["pages"]).count({
      collection: "pages",
    });
    return project(pages, (result) => result.totalDocs);
  },
});

const pageTotalLeak = action({
  config,
  headers,
  name: "page-total-leak",
  kind: "public",
  input: () => undefined,
  handler: async ({ system }): Promise<unknown> =>
    await system("read every page for a test", ["pages"]).find({ collection: "pages" }),
});

const publish = action({
  config,
  headers,
  name: "publish",
  kind: "panel",
  gate: isEditor,
  maxInputBytes: 64,
  input: (raw) => ({ title: String((raw as { title?: unknown }).title) }),
  handler: ({ input, principal }) => ({ published: input.title, by: principal.channel }),
});

const goElsewhere = action({
  config,
  headers,
  name: "go-elsewhere",
  kind: "public",
  input: () => undefined,
  handler: () => {
    throw redirectSignal;
  },
});

const tick = action({
  config,
  headers,
  name: "tick",
  kind: "machine",
  secret: ROUTE_SECRET,
  input: () => undefined,
  handler: () => "ticked",
});

let booted: Booted;
let editor: Record<string, string>;
let viewer: Record<string, string>;
let customer: Record<string, string>;
let editorId: number | string;

const get = (path: string, init: RequestInit = {}) =>
  new Request(`http://localhost${path}`, { method: "GET", ...init });
const post = (
  body: unknown,
  extra: Record<string, string> = {},
  contentType = "application/json"
) =>
  new Request("http://localhost/rename", {
    method: "POST",
    headers: { "content-type": contentType, ...extra },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const read = async (response: Response) => ({
  status: response.status,
  body: (await response.json()) as Record<string, unknown>,
});

beforeAll(async () => {
  booted = await bootFixture();
  provideConfig(booted.payload.config);
  const { payload } = booted;
  await createUser(payload, "admin@test.local", ["admin"], { enableAPIKey: true, apiKey: API_KEY });
  const editorUser = await createUser(payload, "editor@test.local", ["editor"]);
  await createUser(payload, "viewer@test.local", ["viewer"]);
  await payload.create({
    collection: "customers",
    data: { email: "customer@test.local", password: PASSWORD },
    overrideAccess: true,
  });
  editorId = editorUser.id;
  for (const owner of [editorUser.id, editorUser.id]) {
    await payload.create({
      collection: "pages",
      data: { title: "Editor page", owner: owner as number },
      overrideAccess: true,
    });
  }
  await payload.create({
    collection: "pages",
    data: { title: "Other page" },
    overrideAccess: true,
  });
  editor = await login(booted, "users", "editor@test.local");
  viewer = await login(booted, "users", "viewer@test.local");
  customer = await login(booted, "customers", "customer@test.local");
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("route", () => {
  it("hands a public handler a caller with the request's rights, the request and the params", async () => {
    const context = { params: Promise.resolve({ slug: "home" }) };
    expect(await read(await countPages(get("/count?q=x"), context))).toEqual({
      status: 200,
      body: { visible: 0, query: "x", params: { slug: "home" } },
    });
    expect((await read(await countPages(get("/count", { headers: editor })))).body.visible).toBe(2);
  });

  it("refuses a panel route to anonymous, foreign, api-key and ungated callers with generic bodies", async () => {
    const body = { title: "New" };
    expect(await read(await renamePage(post(body)))).toEqual({
      status: 401,
      body: { error: "Unauthorized" },
    });
    for (const refused of [customer, { authorization: `users API-Key ${API_KEY}` }, viewer]) {
      expect(await read(await renamePage(post(body, refused)))).toEqual({
        status: 403,
        body: { error: "Forbidden" },
      });
    }
    expect(await read(await renamePage(post(body, editor)))).toEqual({
      status: 200,
      body: { title: "New", user: editorId },
    });
  });

  it("opens a gated route only to whom its gate admits, of any collection", async () => {
    expect(await read(await customerOrders(get("/orders")))).toEqual({
      status: 401,
      body: { error: "Unauthorized" },
    });
    for (const refused of [editor, viewer, { authorization: `users API-Key ${API_KEY}` }]) {
      expect(await read(await customerOrders(get("/orders", { headers: refused })))).toEqual({
        status: 403,
        body: { error: "Forbidden" },
      });
    }
    expect(await read(await customerOrders(get("/orders", { headers: customer })))).toEqual({
      status: 200,
      body: { visible: 0 },
    });
  });

  it("needs JSON, caps the body, parses the input and checks the method", async () => {
    expect((await renamePage(post({ title: "x" }, editor, "text/plain"))).status).toBe(415);
    expect((await renamePage(post({ title: "x".repeat(300) }, editor))).status).toBe(413);
    expect(await read(await renamePage(post("{not json", editor)))).toEqual({
      status: 400,
      body: { error: "Invalid JSON" },
    });
    expect(await read(await renamePage(post({}, editor)))).toEqual({
      status: 400,
      body: { error: "title is required" },
    });
    expect((await renamePage(get("/rename", { headers: editor }))).status).toBe(405);
    expect((await countPages(get("/count", { method: "HEAD" }))).status).toBe(200);
  });

  it("checks a machine secret where the route reads it, and answers 404 without a secret", async () => {
    expect((await previewInit(get("/init?previewSecret=wrong"))).status).toBe(401);
    expect((await previewInit(get("/init"))).status).toBe(401);
    await expect(previewInit(get(`/init?previewSecret=${ROUTE_SECRET}`))).rejects.toBe(
      redirectSignal
    );
    expect((await disabled(get("/disabled"))).status).toBe(404);
  });

  it("answers a thrown error and an unprojected system result with a generic 500", async () => {
    const bearer = { headers: { authorization: `Bearer ${ROUTE_SECRET}` } };
    for (const response of [await failing(get("/fail")), await leaking(get("/leak", bearer))]) {
      const text = await response.text();
      expect(response.status).toBe(500);
      expect(text).toBe('{"error":"Internal Server Error"}');
    }
    expect(await read(await projected(get("/projected", bearer)))).toEqual({
      status: 200,
      body: { total: 3 },
    });
  });
});

describe("action", () => {
  it("answers with data for a caller the gate admits and a generic error otherwise", async () => {
    headersOfAction = new Headers(editor);
    expect(await publish({ title: "Hello" })).toEqual({
      ok: true,
      data: { published: "Hello", by: "session" },
    });
    headersOfAction = new Headers(viewer);
    expect(await publish({ title: "Hello" })).toEqual({
      ok: false,
      status: 403,
      error: "Forbidden",
    });
    headersOfAction = new Headers();
    expect(await publish({ title: "Hello" })).toEqual({
      ok: false,
      status: 401,
      error: "Unauthorized",
    });
  });

  it("gives a public handler a system that is limited to its slugs and branded", async () => {
    headersOfAction = new Headers();
    expect(await pageTotal()).toEqual({ ok: true, data: 3 });
    expect(await pageTotalLeak()).toEqual({
      ok: false,
      status: 500,
      error: "Internal Server Error",
    });
  });

  it("caps the input, counting form data too", async () => {
    headersOfAction = new Headers(editor);
    expect(await publish({ title: "x".repeat(100) })).toMatchObject({ ok: false, status: 413 });
    const form = new FormData();
    form.set("title", "x".repeat(100));
    expect(await publish(form)).toMatchObject({ ok: false, status: 413 });
  });

  it("lets a Next redirect through and checks a machine bearer secret", async () => {
    await expect(goElsewhere()).rejects.toBe(redirectSignal);
    headersOfAction = new Headers({ authorization: "Bearer wrong" });
    expect(await tick()).toEqual({ ok: false, status: 401, error: "Unauthorized" });
    headersOfAction = new Headers({ authorization: `Bearer ${ROUTE_SECRET}` });
    expect(await tick()).toEqual({ ok: true, data: "ticked" });
  });

  it("opens a gated action only to whom its gate admits", async () => {
    headersOfAction = new Headers();
    expect(await customerAction()).toMatchObject({ ok: false, status: 401 });
    headersOfAction = new Headers(editor);
    expect(await customerAction()).toMatchObject({ ok: false, status: 403 });
    headersOfAction = new Headers(customer);
    expect(await customerAction()).toEqual({ ok: true, data: "for customers" });
    headersOfAction = new Headers();
  });

  it("refuses a gated definition without a gate when it is defined", () => {
    expect(() =>
      route({
        config,
        method: "GET",
        kind: "gated",
        gate: (() => Promise.resolve(true)) as never,
        handler: () => undefined,
      })
    ).toThrow("a gated kind needs a gate");
  });

  it("refuses a panel definition without a gate when it is defined", () => {
    expect(() =>
      action({
        config,
        headers,
        name: "ungated",
        kind: "panel",
        gate: (() => Promise.resolve(true)) as never,
        input: () => undefined,
        handler: () => undefined,
      })
    ).toThrow("a panel kind needs a gate");
  });
});

describe("route and action when Payload cannot start", () => {
  it("answer a logged, generic 500 without the error text", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const unstartable = Promise.reject(new Error("connect to postgres://admin:hunter2@db failed"));
    unstartable.catch(() => undefined);
    const handler = route({
      config: unstartable,
      method: "GET",
      kind: "public",
      handler: () => "served",
    });
    const run = action({
      config: unstartable,
      headers,
      name: "unstarted",
      kind: "public",
      input: () => undefined,
      handler: () => "served",
    });

    const response = await handler(new Request("http://localhost/next/unstarted"));

    expect(response.status).toBe(500);
    expect(await response.text()).toBe(JSON.stringify({ error: "Internal Server Error" }));
    expect(await run()).toEqual({ ok: false, status: 500, error: "Internal Server Error" });
    expect(
      logged.mock.calls.map(([message, error]) => [message, (error as Error).message])
    ).toEqual([
      [
        "[guard] GET /next/unstarted could not start",
        "connect to postgres://admin:hunter2@db failed",
      ],
      ["[guard] action unstarted could not start", "connect to postgres://admin:hunter2@db failed"],
    ]);
    logged.mockRestore();
  });
});
