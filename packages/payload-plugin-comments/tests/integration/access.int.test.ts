import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { type Booted, boot, call, json } from "../support/fixture";
import { type Seed, seedTenants } from "../support/seed";

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: async () => ({ data: { id: "stub" }, error: null }) };
  },
}));

let booted: Booted;
let seed: Seed;
let commentOnA: number;

const endpoints = () =>
  [
    {
      path: "/list",
      body: { collectionSlug: "pages", documentId: seed.pages.a },
      capability: "view",
    },
    { path: "/unread-mentions-count", body: {}, capability: "view" },
    { path: "/document-titles", body: { comments: [] }, capability: "view" },
    { path: "/field-labels", body: { comments: [] }, capability: "view" },
    { path: "/mark-read", body: { commentId: commentOnA }, capability: "view" },
    { path: "/delete", body: { id: commentOnA }, capability: "view" },
    { path: "/mentionable-users", body: {}, capability: "comment" },
    {
      path: "/create",
      body: { collectionSlug: "pages", documentId: seed.pages.a, text: "hello" },
      capability: "comment",
    },
    { path: "/resolve", body: { id: commentOnA, resolved: true }, capability: "resolve" },
  ] as const;

beforeAll(async () => {
  booted = await boot();
  seed = await seedTenants(booted);
  const response = await call(
    booted,
    "/create",
    { collectionSlug: "pages", documentId: seed.pages.a, text: "first" },
    seed.headers.editor
  );
  commentOnA = ((await response.json()) as { id: number }).id;
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("every comments endpoint", () => {
  it("refuses anonymous callers with 401", async () => {
    for (const { path, body } of endpoints()) {
      expect((await call(booted, path, body)).status, path).toBe(401);
    }
    expect((await booted.request("/comments-plugin/capabilities")).status).toBe(401);
  });

  it("refuses users of another auth collection with 403", async () => {
    for (const { path, body } of endpoints()) {
      expect((await call(booted, path, body, seed.headers.customer)).status, path).toBe(403);
    }
  });

  it("refuses a panel user who holds no capability with 403", async () => {
    for (const { path, body } of endpoints()) {
      expect((await call(booted, path, body, seed.headers.noRole)).status, path).toBe(403);
    }
  });

  it("refuses a user whose admin access the project denies, whatever roles they hold", async () => {
    for (const { path, body } of endpoints()) {
      expect((await call(booted, path, body, seed.headers.suspended)).status, path).toBe(403);
    }
    const capabilities = await booted.request("/comments-plugin/capabilities", {
      headers: seed.headers.suspended,
    });
    expect(capabilities.status).toBe(403);
  });

  it("refuses a viewer the comment and resolve endpoints", async () => {
    for (const { path, body, capability } of endpoints()) {
      if (capability !== "view") {
        expect((await call(booted, path, body, seed.headers.viewer)).status, path).toBe(403);
      }
    }
  });
});

describe("a user with the capability but no right on the target", () => {
  it("cannot list, create on, resolve, mark or delete comments of a document in another tenant", async () => {
    const { outsider } = seed.headers;
    const onA = { collectionSlug: "pages", documentId: seed.pages.a };
    expect((await call(booted, "/list", onA, outsider)).status).toBe(404);
    expect((await call(booted, "/create", { ...onA, text: "x" }, outsider)).status).toBe(404);
    expect((await call(booted, "/unread-mentions-count", onA, outsider)).status).toBe(404);
    expect(
      (await call(booted, "/resolve", { id: commentOnA, resolved: true }, outsider)).status
    ).toBe(404);
    expect((await call(booted, "/mark-read", { commentId: commentOnA }, outsider)).status).toBe(
      404
    );
    expect((await call(booted, "/delete", { id: commentOnA }, outsider)).status).toBe(404);
    const all = (await (await call(booted, "/list", {}, outsider)).json()) as unknown[];
    expect(all).toEqual([]);
  });

  it("cannot reach a document the project's read access hides from them", async () => {
    const hidden = { collectionSlug: "pages", documentId: seed.pages.hidden };
    expect((await call(booted, "/list", hidden, seed.headers.editor)).status).toBe(404);
    expect(
      (await call(booted, "/create", { ...hidden, text: "x" }, seed.headers.editor)).status
    ).toBe(404);
    expect(
      (await call(booted, "/create", { ...hidden, text: "x" }, seed.headers.admin)).status
    ).toBe(201);
  });

  it("cannot comment on a global they cannot read", async () => {
    const vault = { globalSlug: "vault", text: "x" };
    expect((await call(booted, "/create", vault, seed.headers.editor)).status).toBe(404);
    expect((await call(booted, "/list", { globalSlug: "vault" }, seed.headers.editor)).status).toBe(
      404
    );
  });

  it("gets no title of a document they cannot read", async () => {
    const response = await call(
      booted,
      "/document-titles",
      { comments: [{ collectionSlug: "pages", documentId: seed.pages.b }] },
      seed.headers.editor
    );
    expect(response.status).toBe(200);
    expect(JSON.stringify(await response.json())).not.toContain("Page B");
  });
});

const routes = (collection: string, id: number) => [
  { method: "GET", path: `/${collection}` },
  { method: "GET", path: `/${collection}/${id}` },
  { method: "POST", path: `/${collection}`, body: {} },
  { method: "PATCH", path: `/${collection}/${id}`, body: { text: "edited" } },
  { method: "DELETE", path: `/${collection}/${id}` },
];

describe("the plugin's collections over REST", () => {
  it("refuses every read and write on comments, even to an admin", async () => {
    for (const { method, path, body } of routes("comments", commentOnA)) {
      const init = body
        ? json(body, seed.headers.admin, method)
        : { method, headers: seed.headers.admin };
      expect((await booted.request(path, init)).status, `${method} ${path}`).toBe(403);
    }
    const stored = await booted.payload.findByID({
      collection: "comments" as never,
      id: commentOnA,
      overrideAccess: true,
    });
    expect((stored as unknown as { text: string }).text).toBe("first");
  });

  it("refuses every read and write on comment-reads, even to an admin", async () => {
    const row = await booted.payload.create({
      collection: "comment-reads" as never,
      data: {
        comment: commentOnA,
        user: seed.staff.viewer.id,
        readAt: new Date().toISOString(),
      } as never,
      overrideAccess: true,
    });
    for (const { method, path, body } of routes("comment-reads", row.id as number)) {
      const init = body
        ? json(body, seed.headers.admin, method)
        : { method, headers: seed.headers.admin };
      expect((await booted.request(path, init)).status, `${method} ${path}`).toBe(403);
    }
  });
});
