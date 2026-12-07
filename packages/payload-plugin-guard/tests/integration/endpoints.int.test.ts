import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { bootFixture, type Booted, createUser, json, login, PASSWORD } from "../support/fixture";
import { MACHINE_SECRET, REFUSED_TITLE } from "../support/notesPlugin";

const API_KEY = "admin-api-key-for-tests";

let booted: Booted;
let admin: Record<string, string>;
let editor: Record<string, string>;
let viewer: Record<string, string>;
let customer: Record<string, string>;
let editorId: number | string;
let viewerPageId: number | string;
let adminPageId: number | string;

const apiKey = { authorization: `users API-Key ${API_KEY}` };

const asText = (headers: Record<string, string>) => ({
  method: "POST",
  headers: { ...headers, "content-type": "text/plain" },
  body: JSON.stringify({ text: "hi" }),
});

const call = async (path: string, init?: RequestInit) => {
  const response = await booted.request(path, init);
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : undefined, text };
};

beforeAll(async () => {
  booted = await bootFixture();
  const { payload } = booted;
  const adminUser = await createUser(payload, "admin@test.local", ["admin"], {
    enableAPIKey: true,
    apiKey: API_KEY,
  });
  const editorUser = await createUser(payload, "editor@test.local", ["editor"]);
  const viewerUser = await createUser(payload, "viewer@test.local", ["viewer"]);
  await payload.create({
    collection: "customers",
    data: { email: "customer@test.local", password: PASSWORD },
    overrideAccess: true,
  });
  editorId = editorUser.id;
  viewerPageId = (
    await payload.create({
      collection: "pages",
      data: { title: "Viewer page", owner: viewerUser.id as number },
      overrideAccess: true,
    })
  ).id;
  adminPageId = (
    await payload.create({
      collection: "pages",
      data: { title: "Admin page", owner: adminUser.id as number },
      overrideAccess: true,
    })
  ).id;
  admin = await login(booted, "users", "admin@test.local");
  editor = await login(booted, "users", "editor@test.local");
  viewer = await login(booted, "users", "viewer@test.local");
  customer = await login(booted, "customers", "customer@test.local");
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("panel endpoints", () => {
  it("answers 401 to an anonymous caller", async () => {
    expect((await call("/notes/echo", json({ text: "hi" }))).status).toBe(401);
  });

  it("answers 403 to a user of another auth collection", async () => {
    expect((await call("/notes/echo", json({ text: "hi" }, customer))).status).toBe(403);
  });

  it("answers 403 to a panel user whose role lacks the capability", async () => {
    expect((await call("/notes/echo", json({ text: "hi" }, viewer))).status).toBe(403);
  });

  it("answers 403 to a channel the endpoint does not list", async () => {
    expect((await call("/notes/echo", json({ text: "hi" }, apiKey))).status).toBe(403);
  });

  it("runs the handler for a panel user with the capability", async () => {
    const result = await call("/notes/echo", json({ text: "hi" }, editor));
    expect(result).toMatchObject({ status: 200, body: { echo: "hi", user: editorId } });
  });

  it("accepts an API key where the endpoint lists that channel", async () => {
    const result = await call("/notes/whoami", { headers: apiKey });
    expect(result).toMatchObject({ status: 200, body: { kind: "panel", channel: "api-key" } });
    const session = await call("/notes/whoami", { headers: viewer });
    expect(session).toMatchObject({ status: 200, body: { channel: "session" } });
  });
});

describe("machine endpoints", () => {
  const tick = (authorization?: string) =>
    call("/notes/tick", json({ text: "tick" }, authorization ? { authorization } : {}));

  it("refuses a missing or wrong secret, and a logged-in admin without it", async () => {
    expect((await tick()).status).toBe(401);
    expect((await tick("Bearer wrong-secret")).status).toBe(401);
    expect((await call("/notes/tick", json({ text: "tick" }, admin))).status).toBe(401);
  });

  it("runs the handler with the secret, writing through system", async () => {
    const result = await tick(`Bearer ${MACHINE_SECRET}`);
    expect(result.status).toBe(200);
    expect(result.body.id).toBeDefined();
  });

  it("does not register an endpoint whose secret is empty", async () => {
    expect((await call("/notes/disabled")).status).toBe(404);
  });
});

describe("public endpoints", () => {
  it("answers anyone and gives the handler neither caller nor system", async () => {
    const result = await call("/notes/ping");
    expect(result).toMatchObject({
      status: 200,
      body: { args: ["input", "params", "query", "req"] },
    });
  });
});

describe("requests", () => {
  it("refuses text/plain on state-changing endpoints", async () => {
    expect((await call("/notes/echo", asText(editor))).status).toBe(415);
    expect(
      (await call("/notes/tick", asText({ authorization: `Bearer ${MACHINE_SECRET}` }))).status
    ).toBe(415);
  });

  it("refuses a body over maxBodyBytes", async () => {
    const result = await call("/notes/echo", json({ text: "x".repeat(2000) }, editor));
    expect(result.status).toBe(413);
  });

  it("answers 400 to input the endpoint rejects, and to broken JSON", async () => {
    expect(await call("/notes/echo", json({ text: 42 }, editor))).toMatchObject({
      status: 400,
      body: { error: "Invalid input" },
    });
    const broken = { ...json({}, editor), body: "{not json" };
    expect((await call("/notes/echo", broken)).status).toBe(400);
  });

  it("answers a thrown error with a generic body and GuardError with its own message", async () => {
    const thrown = await call("/notes/fail", json({}, editor));
    expect(thrown).toMatchObject({ status: 500, body: { error: "Internal Server Error" } });
    expect(thrown.text).not.toContain("hunter2");
    const guarded = await call("/notes/fail", json({ guardError: true }, editor));
    expect(guarded).toMatchObject({
      status: 409,
      body: { error: "This note is already published" },
    });
  });
});

describe("caller and system inside endpoints", () => {
  it("does not let caller read past access", async () => {
    expect(await call(`/notes/page/${viewerPageId}`, { headers: viewer })).toMatchObject({
      status: 200,
      body: { title: "Viewer page" },
    });
    expect((await call(`/notes/page/${adminPageId}`, { headers: viewer })).status).toBe(404);
    expect((await call("/notes/page/999999", { headers: viewer })).status).toBe(404);
  });

  it("refuses to return a system result, or a document inside one, without project()", async () => {
    expect((await call("/notes/leak", { headers: viewer })).status).toBe(500);
    expect((await call("/notes/leak-doc", { headers: viewer })).status).toBe(500);
    expect(await call("/notes/projected", { headers: viewer })).toMatchObject({
      status: 200,
      body: { total: 2 },
    });
  });

  it("refuses system on a slug outside the plugin's owns and manages", async () => {
    const result = await call("/notes/outside", { headers: viewer });
    expect(result.status).toBe(500);
    expect(result.body).toEqual({ error: "Internal Server Error" });
  });

  it("accepts only managed slugs in guard.slug", async () => {
    expect(await call("/notes/slug", json({ collection: "pages" }, editor))).toMatchObject({
      status: 200,
      body: { slug: "pages" },
    });
    expect(await call("/notes/slug", json({ collection: "users" }, editor))).toMatchObject({
      status: 400,
      body: { error: "Unknown collection" },
    });
  });
});

describe("plugin-owned data", () => {
  it("refuses a locked operation over REST, even for an admin", async () => {
    expect((await call("/notes-log", json({ text: "direct" }, admin))).status).toBe(403);
    const notes = await booted.payload.find({ collection: "notes-log", overrideAccess: true });
    const id = notes.docs[0]?.id;
    expect((await call(`/notes-log/${id}`, { method: "DELETE", headers: admin })).status).toBe(403);
    expect((await call(`/notes-log/${id}`, { method: "GET", headers: admin })).status).toBe(200);
  });

  it("stamps the server field from the request user on a write that carries one", async () => {
    const result = await call("/notes/note", json({ text: "stamped" }, editor));
    expect(result).toMatchObject({ status: 200, body: { author: editorId } });
  });

  it("keeps a server field out of REST writes and lets system write it", async () => {
    await call(`/pages/${adminPageId}`, {
      ...json({ notesStamp: "forged" }, admin),
      method: "PATCH",
    });
    const forged = await booted.payload.findByID({ collection: "pages", id: adminPageId });
    expect(forged.notesStamp ?? null).toBeNull();
    const stamped = await call("/notes/stamp-page", json({ id: adminPageId }, editor));
    expect(stamped).toMatchObject({ status: 200, body: { notesStamp: "stamped by the plugin" } });
  });
});

describe("capability lookup", () => {
  it("tells a panel user which of the plugin's capabilities they hold", async () => {
    expect(await call("/notes/capabilities", { headers: viewer })).toMatchObject({
      status: 200,
      body: { publish: false, read: true },
    });
    expect((await call("/notes/capabilities", { headers: editor })).body).toEqual({
      publish: true,
      read: true,
    });
  });

  it("answers like a panel endpoint to everyone else", async () => {
    expect((await call("/notes/capabilities")).status).toBe(401);
    expect((await call("/notes/capabilities", { headers: customer })).status).toBe(403);
    expect((await call("/notes/capabilities", { headers: apiKey })).status).toBe(403);
  });
});

describe("logging", () => {
  const logged = async (run: () => Promise<unknown>) => {
    const warn = vi.spyOn(booted.payload.logger, "warn");
    const error = vi.spyOn(booted.payload.logger, "error");
    try {
      await run();
      return {
        warnings: warn.mock.calls.map(([fields]) => (fields as { guard?: unknown }).guard),
        errors: error.mock.calls.length,
        text: JSON.stringify(warn.mock.calls),
      };
    } finally {
      warn.mockRestore();
      error.mockRestore();
    }
  };

  it("warns about a refused capability with the plugin, capability and principal, never the body", async () => {
    const refused = await logged(() => call("/notes/echo", json({ text: "secret body" }, viewer)));
    expect(refused.warnings).toEqual([
      expect.objectContaining({
        plugin: "notes",
        capability: "publish",
        endpoint: "POST /notes/echo",
        status: 403,
        principal: expect.objectContaining({ kind: "panel", channel: "session" }),
      }),
    ]);
    expect(refused.text).not.toContain("secret body");
    const anonymous = await logged(() => call("/notes/echo", json({ text: "hi" })));
    expect(anonymous.warnings).toEqual([
      expect.objectContaining({ status: 401, principal: { kind: "anonymous", channel: "none" } }),
    ]);
  });

  it("does not log a routine not-found answer", async () => {
    const missing = await logged(() => call("/notes/page/999999", { headers: viewer }));
    expect(missing).toMatchObject({ warnings: [], errors: 0 });
  });

  it("answers a GuardError from a guarded hook with its status and warns with the hook", async () => {
    const result = await logged(() => call("/pages", json({ title: REFUSED_TITLE }, editor)));
    expect(result.warnings).toEqual([
      expect.objectContaining({ plugin: "notes", status: 403, hook: "collections.pages create" }),
    ]);
    const response = await call("/pages", json({ title: REFUSED_TITLE }, editor));
    expect(response.status).toBe(403);
    expect(response.text).toContain("This title is refused by the notes plugin");
  });
});
