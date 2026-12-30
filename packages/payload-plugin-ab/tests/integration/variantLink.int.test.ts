import type { Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { boot, type Booted, createUser, json, login, manifestOf } from "../support/fixture";

let booted: Booted;
let payload: Payload;
let headers: Record<"admin" | "editor", Record<string, string>>;
let editorId: number;

const page = async (data: Record<string, unknown>) =>
  (await payload.create({
    collection: "pages" as never,
    data: { tenant: "a", _status: "published", ...data } as never,
    overrideAccess: true,
  })) as unknown as { id: number };

const variantOf = (parentId: number, slug: string, share = 1, extra = {}) =>
  page({ slug, owner: editorId, _abVariantOf: parentId, _abPassPercentage: share, ...extra });

const stored = async (id: number) =>
  (await payload.findByID({
    collection: "pages" as never,
    id,
    depth: 0,
    draft: true,
  })) as unknown as Record<string, unknown>;

const patch = (id: number, body: unknown, who: Record<string, string>) =>
  booted.request(`/pages/${id}`, json(body, who, "PATCH"));

beforeAll(async () => {
  booted = await boot();
  payload = booted.payload;
  await createUser(payload, "admin@test.local", ["admin"]);
  editorId = (await createUser(payload, "editor@test.local", ["editor"])).id as number;
  headers = {
    admin: await login(booted, "users", "admin@test.local"),
    editor: await login(booted, "users", "editor@test.local"),
  };
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("linking a document to a parent over REST", () => {
  it("refuses to create a variant of a parent the caller may not update", async () => {
    const foreignParent = await page({ slug: "foreign", owner: 999 });
    const response = await booted.request(
      "/pages",
      json(
        { slug: "sneaky", owner: editorId, _abVariantOf: foreignParent.id, _status: "published" },
        headers.editor
      )
    );
    expect(response.status).toBe(403);
    const { totalDocs } = await payload.count({
      collection: "pages" as never,
      where: { slug: { equals: "sneaky" } },
    });
    expect(totalDocs).toBe(0);
  });

  it.each([
    ["a list of one id", (id: number) => [id]],
    ["an object around a list", (id: number) => ({ id: [id] })],
    ["true, which SQLite stores as 1", () => true],
  ])("refuses a link written as %s", async (_name, linkTo) => {
    const parent = await page({ slug: `shape-${_name}`, owner: 999 });
    const draft = { slug: "shaped", owner: editorId, tenant: "a", _status: "draft" };
    for (const share of [undefined, 70]) {
      const body = { ...draft, _abVariantOf: linkTo(parent.id), _abPassPercentage: share };
      const response = await booted.request("/pages?draft=true", json(body, headers.editor));
      expect(response.status).toBe(400);
    }
  });

  it("takes another spelling of the same id for what it is", async () => {
    const parent = await page({ slug: "spelling", owner: editorId });
    const variant = await variantOf(parent.id, "spelling--v", 20);
    const kept = { title: "New", _abVariantOf: String(parent.id) };
    expect((await patch(variant.id, kept, headers.editor)).status).toBe(200);
    const own = await page({ slug: "itself", owner: editorId });
    const itself = { _abVariantOf: `0${own.id}`, _status: "draft" };
    const response = await booted.request(
      `/pages/${own.id}?draft=true`,
      json(itself, headers.admin, "PATCH")
    );
    expect(response.status).toBe(400);
  });

  it("gives a variant linked without a share 1%, so the test goes on", async () => {
    const parent = await page({ slug: "no-share", owner: editorId });
    await variantOf(parent.id, "no-share--v", 30);
    const body = { slug: "no-share--w", owner: editorId, tenant: "a", _status: "published" };
    const response = await booted.request(
      "/pages",
      json({ ...body, _abVariantOf: parent.id }, headers.editor)
    );
    expect(response.status).toBe(201);
    const served = (await manifestOf(payload))?.["/en/no-share"];
    expect(new Set(served?.map(({ passPercentage }) => passPercentage))).toEqual(new Set([1, 30]));
  });

  it("refuses to attach the caller's own page to a parent the caller may not update", async () => {
    const foreignParent = await page({ slug: "foreign-2", owner: 999 });
    const own = await page({ slug: "own-page", owner: editorId });
    const response = await patch(own.id, { _abVariantOf: foreignParent.id }, headers.editor);
    expect(response.status).toBe(403);
    expect((await stored(own.id))._abVariantOf).toBeFalsy();
  });

  it("refuses to move a variant away from a parent the caller may not update", async () => {
    const foreignParent = await page({ slug: "foreign-3", owner: 999 });
    const ownParent = await page({ slug: "own-parent-3", owner: editorId });
    const variant = await variantOf(foreignParent.id, "foreign-3--v");
    const response = await patch(variant.id, { _abVariantOf: ownParent.id }, headers.editor);
    expect(response.status).toBe(403);
  });

  it("lets an entitled user link a page to a parent they may update", async () => {
    const parent = await page({ slug: "own-parent", owner: editorId });
    const response = await booted.request(
      "/pages",
      json(
        {
          slug: "own-parent--v",
          owner: editorId,
          tenant: "a",
          _abVariantOf: parent.id,
          _abPassPercentage: 1,
        },
        headers.editor
      )
    );
    expect(response.status).toBe(201);
  });

  it("refuses a variant whose tenant differs from its parent's", async () => {
    const parent = await page({ slug: "tenant-parent", owner: editorId, tenant: "a" });
    const created = await booted.request(
      "/pages",
      json(
        { slug: "tenant--v", owner: editorId, tenant: "b", _abVariantOf: parent.id },
        headers.editor
      )
    );
    expect(created.status).toBe(400);
    const variant = await variantOf(parent.id, "tenant--v2");
    const moved = await patch(variant.id, { tenant: "b" }, headers.editor);
    expect(moved.status).toBe(400);
    expect((await stored(variant.id)).tenant).toBe("a");
  });
});

describe("duplicating a variant", () => {
  it("gives a standalone page that leaves the test as it was, also for a user without createVariant", async () => {
    const parent = await page({ slug: "dup-parent", owner: editorId });
    const variant = await variantOf(parent.id, "dup-parent--v", 30);
    const response = await booted.request(
      `/pages/${variant.id}/duplicate`,
      json({ slug: "dup-copy" }, headers.editor)
    );
    expect(response.status).toBe(200);
    const { doc } = (await response.json()) as { doc: { id: number } };
    const copy = await stored(doc.id);
    expect(copy._abVariantOf).toBeFalsy();
    expect(copy._abPassPercentage).toBeFalsy();
    expect((await manifestOf(payload))?.["/en/dup-parent"]).toHaveLength(1);
  });
});

describe("changing a variant's share of traffic", () => {
  it("needs the splitTraffic capability", async () => {
    const parent = await page({ slug: "share-parent", owner: editorId });
    const variant = await variantOf(parent.id, "share-parent--v");
    const response = await patch(variant.id, { _abPassPercentage: 50 }, headers.editor);
    expect(response.status).toBe(403);
    expect((await stored(variant.id))._abPassPercentage).toBe(1);
    const allowed = await patch(variant.id, { _abPassPercentage: 50 }, headers.admin);
    expect(allowed.status).toBe(200);
    expect((await manifestOf(payload))?.["/en/share-parent"]?.[0]?.passPercentage).toBe(50);
  });

  it("refuses a share that is not a whole number from 1 to 99", async () => {
    const parent = await page({ slug: "bad-share", owner: editorId });
    const variant = await variantOf(parent.id, "bad-share--v");
    for (const share of [0, -5, 2.5, 100]) {
      const response = await patch(variant.id, { _abPassPercentage: share }, headers.admin);
      expect(response.status).toBe(400);
    }
  });

  it("refuses a split that leaves the original less than 1%", async () => {
    const parent = await page({ slug: "full", owner: editorId });
    await variantOf(parent.id, "full--a", 60);
    const second = await variantOf(parent.id, "full--b", 1);
    const response = await patch(second.id, { _abPassPercentage: 40 }, headers.admin);
    expect(response.status).toBe(400);
  });
});

describe("a split staged on the original page", () => {
  it("needs the splitTraffic capability", async () => {
    const parent = await page({ slug: "pending", owner: editorId });
    const variant = await variantOf(parent.id, "pending--v");
    const response = await patch(
      parent.id,
      { _abPendingPercentages: { [variant.id]: 40 } },
      headers.editor
    );
    expect(response.status).toBe(403);
    expect((await stored(variant.id))._abPassPercentage).toBe(1);
  });

  it("lets a user without splitTraffic save a draft of a page under test, with the fields the admin form sends", async () => {
    const parent = await page({ slug: "draft-save", owner: editorId });
    const variant = await variantOf(parent.id, "draft-save--v", 20);
    const response = await booted.request(
      `/pages/${parent.id}?draft=true`,
      json(
        {
          title: "Edited in a draft",
          slug: "draft-save",
          owner: editorId,
          tenant: "a",
          _status: "draft",
          _abPassPercentage: null,
          _abVariantOf: null,
          _abPendingPercentages: null,
        },
        headers.editor,
        "PATCH"
      )
    );
    expect(response.status).toBe(200);
    expect((await stored(parent.id)).title).toBe("Edited in a draft");
    expect((await stored(variant.id))._abPassPercentage).toBe(20);
  });

  it("refuses fractional, negative and out-of-range percentages", async () => {
    const parent = await page({ slug: "pending-bad", owner: editorId });
    const variant = await variantOf(parent.id, "pending-bad--v");
    for (const share of [2.5, -60, 0, 150, "40"]) {
      const response = await patch(
        parent.id,
        { _abPendingPercentages: { [variant.id]: share } },
        headers.admin
      );
      expect(response.status).toBe(400);
    }
    expect((await stored(variant.id))._abPassPercentage).toBe(1);
  });

  it("applies a valid split for an entitled user", async () => {
    const parent = await page({ slug: "pending-ok", owner: editorId });
    const variant = await variantOf(parent.id, "pending-ok--v");
    const response = await patch(
      parent.id,
      { _abPendingPercentages: { [variant.id]: 40, unknown: 30 } },
      headers.admin
    );
    expect(response.status).toBe(200);
    expect((await stored(variant.id))._abPassPercentage).toBe(40);
    expect((await manifestOf(payload))?.["/en/pending-ok"]?.[0]?.passPercentage).toBe(40);
  });
});
