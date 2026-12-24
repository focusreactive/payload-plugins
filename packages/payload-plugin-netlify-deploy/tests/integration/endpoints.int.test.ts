import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { boot, type Booted, createUser, json, login, type Role } from "../support/fixture";
import {
  FakeLogSocket,
  fakeNetlify,
  LIVE_DEPLOY,
  OTHER_SITE_DEPLOY,
  PREVIEW_DEPLOY,
  SITE_ID,
} from "../support/netlify";

vi.mock("node:dns/promises", () => ({
  lookup: async () => [{ address: "93.184.215.14", family: 4 }],
}));

const netlify = fakeNetlify();
let booted: Booted;
let headers: Record<Role | "customer", Record<string, string>>;
let ownPage: string;
let otherPage: string;

type Who = keyof typeof headers;

const get = (path: string, who?: Who) => booted.request(path, { headers: who ? headers[who] : {} });
const post = (path: string, body: unknown, who?: Who) =>
  booted.request(path, json(body, who ? headers[who] : {}));

const endpoints = () => [
  { name: "status", send: (who?: Who) => get(`/netlify-deploy/status`, who) },
  {
    name: "log",
    send: (who?: Who) => get(`/netlify-deploy/log?deploy=${PREVIEW_DEPLOY}`, who),
  },
  { name: "build", send: (who?: Who) => post("/netlify-deploy/build", {}, who) },
  {
    name: "discard",
    send: (who?: Who) => post("/netlify-deploy/discard", { deployId: PREVIEW_DEPLOY }, who),
  },
  {
    name: "publish",
    send: (who?: Who) => post("/netlify-deploy/publish", { deployId: PREVIEW_DEPLOY }, who),
  },
];

beforeAll(async () => {
  vi.stubGlobal("fetch", netlify.fetchStub);
  vi.stubGlobal("WebSocket", FakeLogSocket);
  booted = await boot();
  const { payload } = booted;
  await createUser(payload, "users", "admin@test.local", { roles: ["admin"] });
  const editor = await createUser(payload, "users", "editor@test.local", {
    name: "Edith Editor",
    roles: ["editor"],
  });
  await createUser(payload, "users", "viewer@test.local", { name: "Vic", roles: ["viewer"] });
  await createUser(payload, "users", "guest@test.local", { name: "Gus", roles: ["guest"] });
  await createUser(payload, "customers", "customer@test.local");
  const page = (owner: unknown) =>
    payload.create({ collection: "pages", data: { title: "p", owner } as never });
  ownPage = String((await page(editor.id)).id);
  otherPage = String((await page(999)).id);
  headers = {
    admin: await login(booted, "users", "admin@test.local"),
    editor: await login(booted, "users", "editor@test.local"),
    viewer: await login(booted, "users", "viewer@test.local"),
    guest: await login(booted, "users", "guest@test.local"),
    customer: await login(booted, "customers", "customer@test.local"),
  };
});

beforeEach(async () => {
  netlify.reset();
  for (const collection of ["netlify-deploy-locks", "netlify-deploy-builds"] as const) {
    await booted.payload.delete({ collection, where: { id: { exists: true } } });
  }
});

afterAll(async () => {
  await booted?.cleanup();
  vi.unstubAllGlobals();
});

describe("who may call the endpoints", () => {
  it("refuses anonymous callers, users of another auth collection and panel users without the capability", async () => {
    for (const endpoint of endpoints()) {
      const statuses = [
        (await endpoint.send()).status,
        (await endpoint.send("customer")).status,
        (await endpoint.send("guest")).status,
      ];
      expect({ endpoint: endpoint.name, statuses }).toEqual({
        endpoint: endpoint.name,
        statuses: [401, 403, 403],
      });
    }
    expect(netlify.calls).toEqual([]);
  });

  it("gives each action its own capability", async () => {
    expect((await get("/netlify-deploy/status", "viewer")).status).toBe(200);
    expect((await get(`/netlify-deploy/log?deploy=${PREVIEW_DEPLOY}`, "viewer")).status).toBe(403);
    expect((await post("/netlify-deploy/build", {}, "viewer")).status).toBe(403);
    expect(
      (await post("/netlify-deploy/publish", { deployId: PREVIEW_DEPLOY }, "editor")).status
    ).toBe(403);
  });

  it("answers the capability lookup per user", async () => {
    const response = await get("/netlify-deploy/capabilities", "viewer");
    expect(await response.json()).toEqual({
      viewStatus: true,
      viewLog: false,
      build: false,
      discard: false,
      publish: false,
    });
  });

  it("refuses a document the caller may not read, before Netlify is asked", async () => {
    const target = { collection: "pages", id: otherPage };
    const query = new URLSearchParams(target).toString();
    const responses = [
      await get(`/netlify-deploy/status?${query}`, "editor"),
      await get(`/netlify-deploy/log?${query}&deploy=${PREVIEW_DEPLOY}`, "editor"),
      await post("/netlify-deploy/build", target, "editor"),
      await post("/netlify-deploy/discard", { ...target, deployId: PREVIEW_DEPLOY }, "editor"),
    ];
    expect(responses.map((response) => response.status)).toEqual([404, 404, 404, 404]);
    expect(netlify.calls).toEqual([]);
    expect(
      (await get(`/netlify-deploy/status?collection=pages&id=${ownPage}`, "editor")).status
    ).toBe(200);
  });

  it("refuses a collection the plugin is not configured for", async () => {
    const response = await get("/netlify-deploy/status?collection=users&id=1", "admin");
    expect(response.status).toBe(400);
  });

  it("refuses a POST that is not JSON", async () => {
    const response = await booted.request("/netlify-deploy/build", {
      method: "POST",
      headers: { ...headers.editor, "content-type": "text/plain" },
      body: "{}",
    });
    expect(response.status).toBe(415);
    expect(netlify.calls).toEqual([]);
  });
});

describe("requests to Netlify", () => {
  it("refuses a deploy id that is not a Netlify id before it reaches Netlify", async () => {
    for (const deployId of ["../../sites/other", `${PREVIEW_DEPLOY}/restore`, "x".repeat(24)]) {
      const response = await post("/netlify-deploy/publish", { deployId }, "admin");
      expect(response.status).toBe(400);
    }
    const log = await get("/netlify-deploy/log?deploy=..%2F..%2Fsites", "admin");
    expect(log.status).toBe(400);
    expect(netlify.calls).toEqual([]);
  });

  it("refuses a deploy of another site", async () => {
    const response = await post(
      "/netlify-deploy/publish",
      { deployId: OTHER_SITE_DEPLOY },
      "admin"
    );
    expect(response.status).toBe(404);
  });

  it("only talks to the Netlify API host", async () => {
    await get("/netlify-deploy/status", "admin");
    await post("/netlify-deploy/build", {}, "admin");
    expect(netlify.calls.length).toBeGreaterThan(0);
    expect(new Set(netlify.calls.map((call) => call.url.host))).toEqual(
      new Set(["api.netlify.com"])
    );
  });

  it("answers an upstream failure with a generic message", async () => {
    netlify.failNext(500, "upstream secret detail");
    const response = await get("/netlify-deploy/status", "admin");
    expect(response.status).toBe(502);
    const body = await response.text();
    expect(body).not.toContain("upstream secret detail");
    expect(JSON.parse(body)).toEqual({ error: "The request to Netlify failed" });
  });
});

describe("building", () => {
  it("starts one build for two simultaneous requests", async () => {
    netlify.deploys.splice(0, 1);
    const responses = await Promise.all([
      post("/netlify-deploy/build", {}, "editor"),
      post("/netlify-deploy/build", {}, "admin"),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const refused = responses.find((response) => response.status === 409);
    expect(await refused?.json()).toEqual({ error: "A build of this site is being started" });
    expect(netlify.titles).toHaveLength(1);
  });

  it("replaces a start lock that was left behind, but not a fresh one", async () => {
    netlify.deploys.splice(0, 1);
    const lock = (createdAt: string) =>
      booted.payload.create({
        collection: "netlify-deploy-locks",
        data: { site: SITE_ID, createdAt } as never,
      });
    const fresh = await lock(new Date().toISOString());
    expect((await post("/netlify-deploy/build", {}, "editor")).status).toBe(409);
    await booted.payload.delete({ collection: "netlify-deploy-locks", id: fresh.id });
    await lock(new Date(Date.now() - 60_000).toISOString());
    expect((await post("/netlify-deploy/build", {}, "editor")).status).toBe(200);
  });

  it("refuses a second build while the first is being started or running", async () => {
    netlify.deploys.splice(0, 1);
    expect((await post("/netlify-deploy/build", {}, "editor")).status).toBe(200);
    const second = await post("/netlify-deploy/build", {}, "editor");
    expect(second.status).toBe(409);
  });

  it("sends Netlify no user data and shows other users no email", async () => {
    netlify.deploys.splice(0, 1);
    expect((await post("/netlify-deploy/build", {}, "admin")).status).toBe(200);
    expect(netlify.titles).toEqual(["Payload"]);
    for (const call of netlify.calls) {
      expect(call.url.href).not.toContain("test.local");
    }
    const status = await get("/netlify-deploy/status", "viewer");
    const text = await status.text();
    expect(text).not.toContain("@test.local");
    const body = JSON.parse(text) as { current: { startedHere: boolean; startedBy: unknown } };
    expect(body.current).toMatchObject({ startedHere: true, startedBy: null });
  });

  it("names the user who started a build by their name", async () => {
    netlify.deploys.splice(0, 1);
    expect((await post("/netlify-deploy/build", {}, "editor")).status).toBe(200);
    const status = (await (await get("/netlify-deploy/status", "viewer")).json()) as {
      phase: string;
      current: { startedBy: unknown };
    };
    expect(status.phase).toBe("building");
    expect(status.current.startedBy).toBe("Edith Editor");
  });
});

describe("the normal flow", () => {
  it("shows the status of the site", async () => {
    const response = await get("/netlify-deploy/status", "viewer");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      site: { name: "site-a", url: "https://site-a.netlify.app", locked: true },
      phase: "ready",
      current: { id: PREVIEW_DEPLOY, startedHere: false },
    });
  });

  it("reads the build log as plain text", async () => {
    const response = await get(`/netlify-deploy/log?deploy=${PREVIEW_DEPLOY}`, "editor");
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      lines: { text: string; level: string }[];
      done: boolean;
    };
    expect(body.done).toBe(true);
    expect(body.lines.map(({ text, level }) => [text, level])).toEqual([
      ["Building site", "info"],
      ["Error: something failed", "error"],
    ]);
  });

  it("publishes a preview", async () => {
    const response = await post("/netlify-deploy/publish", { deployId: PREVIEW_DEPLOY }, "admin");
    expect(response.status).toBe(200);
    expect(
      netlify.calls.some((call) => call.url.pathname.endsWith(`/deploys/${PREVIEW_DEPLOY}/restore`))
    ).toBe(true);
  });

  it("discards a preview but never what is live", async () => {
    const live = await post("/netlify-deploy/discard", { deployId: LIVE_DEPLOY }, "editor");
    expect(live.status).toBe(409);
    const preview = await post("/netlify-deploy/discard", { deployId: PREVIEW_DEPLOY }, "editor");
    expect(preview.status).toBe(200);
    expect(netlify.deploys.some((deploy) => deploy.id === PREVIEW_DEPLOY)).toBe(false);
  });
});

describe("the plugin's own collections", () => {
  it("cannot be written or read over REST, by an admin included", async () => {
    for (const collection of ["netlify-deploy-locks", "netlify-deploy-builds"]) {
      for (const who of [undefined, "admin"] as const) {
        const created = await post(
          `/${collection}`,
          { site: "x", deployId: "x", startedBy: 1 },
          who
        );
        const read = await get(`/${collection}`, who);
        expect([created.status, read.status]).toEqual([403, 403]);
      }
    }
  });
});
