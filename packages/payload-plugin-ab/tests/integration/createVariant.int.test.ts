import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { boot, type Booted, createUser, json, login, PASSWORD } from "../support/fixture";

let booted: Booted;
let headers: Record<"admin" | "editor" | "viewer" | "customer", Record<string, string>>;
let ownPageId: number;
let otherPageId: number;
let articleId: number;
let mediaId: number;
let editorId: number;

const pageCount = async () =>
  (await booted.payload.count({ collection: "pages" as never })).totalDocs;

const createVariant = (body: unknown, extra: Record<string, string> = {}) =>
  booted.request("/ab/variants", json(body, extra));

beforeAll(async () => {
  booted = await boot();
  const { payload } = booted;
  await createUser(payload, "admin@test.local", ["admin"]);
  const editor = await createUser(payload, "editor@test.local", ["editor"]);
  await createUser(payload, "viewer@test.local", ["viewer"]);
  await payload.create({
    collection: "customers" as never,
    data: { email: "customer@test.local", password: PASSWORD } as never,
    overrideAccess: true,
  });
  const page = (owner: unknown, slug: string) =>
    payload.create({
      collection: "pages" as never,
      data: { title: slug, slug, owner, tenant: "a", _status: "published" } as never,
      overrideAccess: true,
    });
  editorId = editor.id as number;
  ownPageId = (await page(editor.id, "own")).id as number;
  otherPageId = (await page(999, "other")).id as number;
  articleId = (
    await payload.create({
      collection: "articles" as never,
      data: { slug: "article" } as never,
      overrideAccess: true,
    })
  ).id as number;
  mediaId = 1;
  headers = {
    admin: await login(booted, "users", "admin@test.local"),
    editor: await login(booted, "users", "editor@test.local"),
    viewer: await login(booted, "users", "viewer@test.local"),
    customer: await login(booted, "customers", "customer@test.local"),
  };
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("POST /api/ab/variants", () => {
  it("refuses anonymous callers", async () => {
    const response = await createVariant({ collection: "pages", id: ownPageId });
    expect(response.status).toBe(401);
  });

  it("refuses users of another auth collection", async () => {
    const response = await createVariant({ collection: "pages", id: ownPageId }, headers.customer);
    expect(response.status).toBe(403);
  });

  it("refuses a panel user without the createVariant capability", async () => {
    const response = await createVariant({ collection: "pages", id: ownPageId }, headers.viewer);
    expect(response.status).toBe(403);
  });

  it("refuses a collection the plugin is not configured for", async () => {
    const response = await createVariant({ collection: "articles", id: articleId }, headers.admin);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Unknown collection" });
  });

  it("refuses an upload collection", async () => {
    const response = await createVariant({ collection: "media", id: mediaId }, headers.admin);
    expect(response.status).toBe(400);
  });

  it("refuses a caller who can read the parent but not update it, and creates nothing", async () => {
    const before = await pageCount();
    const response = await createVariant({ collection: "pages", id: otherPageId }, headers.editor);
    expect(response.status).toBe(403);
    expect(await pageCount()).toBe(before);
  });

  it("answers a missing parent with a generic not-found body", async () => {
    const response = await createVariant({ collection: "pages", id: 999_999 }, headers.editor);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Not Found" });
  });

  it("refuses a body that is not JSON", async () => {
    const response = await booted.request("/ab/variants", {
      method: "POST",
      headers: { "content-type": "text/plain", ...headers.editor },
      body: JSON.stringify({ collection: "pages", id: ownPageId }),
    });
    expect(response.status).toBe(415);
  });

  it("copies the parent for an entitled user, linked to it with the initial share", async () => {
    const response = await createVariant(
      { collection: "pages", id: ownPageId, slugField: "title", collectionSlug: "articles" },
      headers.editor
    );
    expect(response.status).toBe(201);
    const body = (await response.json()) as { id: number; slug: string; passPercentage: number };
    expect(body.slug).toMatch(/^own--[0-9a-f]{6}$/u);
    expect(body.passPercentage).toBe(1);
    const copy = (await booted.payload.findByID({
      collection: "pages" as never,
      id: body.id,
      draft: true,
    })) as unknown as Record<string, unknown>;
    expect(copy._abVariantOf).toMatchObject({ id: ownPageId });
    expect(copy._abPassPercentage).toBe(1);
    expect(copy.slug).toBe(body.slug);
    expect(copy.title).toBe("own");
    expect(copy.tenant).toBe("a");
    expect(copy.owner).toBe(
      (await booted.payload.findByID({ collection: "pages" as never, id: ownPageId })).owner
    );
  });

  it("mirrors the parent's status, so a draft parent gives a draft variant", async () => {
    const draftParent = await booted.payload.create({
      collection: "pages" as never,
      data: { slug: "draft-parent", owner: editorId, _status: "draft" } as never,
      draft: true,
      overrideAccess: true,
    });
    const response = await createVariant(
      { collection: "pages", id: draftParent.id },
      headers.editor
    );
    expect(response.status).toBe(201);
    const { id } = (await response.json()) as { id: number };
    const copy = await booted.payload.findByID({ collection: "pages" as never, id, draft: true });
    expect((copy as { _status?: string })._status).toBe("draft");
    const published = await booted.payload.findByID({
      collection: "pages" as never,
      id: ownPageId,
    });
    expect((published as { _status?: string })._status).toBe("published");
  });

  it("refuses to make a variant of a variant", async () => {
    const { docs } = await booted.payload.find({
      collection: "pages" as never,
      where: { _abVariantOf: { equals: ownPageId } },
      draft: true,
    });
    const response = await createVariant({ collection: "pages", id: docs[0]?.id }, headers.editor);
    expect(response.status).toBe(400);
  });
});
