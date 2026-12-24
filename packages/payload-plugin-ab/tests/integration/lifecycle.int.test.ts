import type { Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { boot, type Booted, createUser, json, login, manifestOf } from "../support/fixture";

let booted: Booted;
let payload: Payload;
let admin: Record<string, string>;

type Doc = Record<string, unknown> & { id: number };

const create = async (data: Record<string, unknown>, draft = false) =>
  (await payload.create({
    collection: "pages" as never,
    data: { _status: draft ? "draft" : "published", ...data } as never,
    draft,
    overrideAccess: true,
  })) as unknown as Doc;

const read = async (id: number, draft: boolean) =>
  (await payload.findByID({
    collection: "pages" as never,
    id,
    depth: 0,
    draft,
  })) as unknown as Doc;

const exists = async (id: number) =>
  (await payload.count({ collection: "pages" as never, where: { id: { equals: id } } })).totalDocs >
  0;

const entry = async (key: string) => (await manifestOf(payload))?.[key];

const records = async () =>
  (await payload.find({ collection: "ab-experiments" as never, pagination: false })).docs.map(
    (doc) => (doc as { manifestKey?: string }).manifestKey
  );

const patch = (id: number, body: unknown, query = "") =>
  booted.request(`/pages/${id}${query}`, json(body, admin, "PATCH"));

beforeAll(async () => {
  booted = await boot();
  payload = booted.payload;
  await createUser(payload, "admin@test.local", ["admin"]);
  admin = await login(booted, "users", "admin@test.local");
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("the manifest follows what is published", () => {
  it("lists published variants in every locale and leaves drafts out", async () => {
    const parent = await create({ slug: "about" });
    await create({ slug: "about--a", _abVariantOf: parent.id, _abPassPercentage: 20 });
    await create({ slug: "about--b", _abVariantOf: parent.id, _abPassPercentage: 5 }, true);
    expect(await entry("/en/about")).toEqual([
      { bucket: "about--a", rewritePath: "/en/about--a", passPercentage: 20 },
    ]);
    expect(await entry("/de/about")).toHaveLength(1);
    expect(await records()).toEqual(expect.arrayContaining(["/en/about", "/de/about"]));
    await patch(parent.id, { title: "About us" });
    expect((await records()).filter((key) => key === "/en/about")).toHaveLength(1);
  });

  it("stages a split as variant drafts until the original is published", async () => {
    const parent = await create({ slug: "split" });
    const variant = await create({
      slug: "split--a",
      _abVariantOf: parent.id,
      _abPassPercentage: 10,
    });
    const draftSave = await patch(
      parent.id,
      { _status: "draft", _abPendingPercentages: { [variant.id]: 30 } },
      "?draft=true"
    );
    expect(draftSave.status).toBe(200);
    expect((await read(variant.id, true))._abPassPercentage).toBe(30);
    expect((await read(variant.id, false))._abPassPercentage).toBe(10);
    expect((await entry("/en/split"))?.[0]?.passPercentage).toBe(10);

    expect((await patch(parent.id, { _status: "published" })).status).toBe(200);
    expect((await read(variant.id, false))._abPassPercentage).toBe(30);
    expect((await entry("/en/split"))?.[0]?.passPercentage).toBe(30);
  });

  it("publishes only the share of a variant that has unpublished edits", async () => {
    const parent = await create({ slug: "dirty" });
    const variant = await create({
      slug: "dirty--a",
      title: "live",
      _abVariantOf: parent.id,
      _abPassPercentage: 10,
    });
    await payload.update({
      collection: "pages" as never,
      id: variant.id,
      data: { title: "work in progress" } as never,
      draft: true,
      overrideAccess: true,
    });
    const response = await patch(parent.id, {
      _status: "published",
      _abPendingPercentages: { [variant.id]: 25 },
    });
    expect(response.status).toBe(200);
    const live = await read(variant.id, false);
    expect(live._abPassPercentage).toBe(25);
    expect(live.title).toBe("live");
    expect((await read(variant.id, true)).title).toBe("work in progress");
  });

  it("drops a variant from the manifest when it moves to another parent", async () => {
    const first = await create({ slug: "first" });
    const second = await create({ slug: "second" });
    const variant = await create({ slug: "moving", _abVariantOf: first.id, _abPassPercentage: 10 });
    expect(await entry("/en/first")).toHaveLength(1);
    expect((await patch(variant.id, { _abVariantOf: second.id })).status).toBe(200);
    expect(await entry("/en/first")).toBeUndefined();
    expect((await entry("/en/second"))?.[0]?.bucket).toBe("moving");
  });

  it("keeps the entry of the first page that owns a path when another page maps to the same path", async () => {
    const first = await create({ slug: "shared~one" });
    await create({ slug: "shared--a", _abVariantOf: first.id, _abPassPercentage: 10 });
    const second = await create({ slug: "shared~two" });
    await create({ slug: "shared--b", _abVariantOf: second.id, _abPassPercentage: 20 });
    expect((await entry("/en/shared"))?.map((variant) => variant.bucket)).toEqual(["shared--a"]);

    await payload.delete({ collection: "pages" as never, id: second.id, overrideAccess: true });
    expect((await entry("/en/shared"))?.map((variant) => variant.bucket)).toEqual(["shared--a"]);

    await payload.delete({ collection: "pages" as never, id: first.id, overrideAccess: true });
    expect(await entry("/en/shared")).toBeUndefined();
  });

  it("moves the entry when the original page's path changes", async () => {
    const parent = await create({ slug: "old-path" });
    await create({ slug: "old-path--a", _abVariantOf: parent.id, _abPassPercentage: 10 });
    expect((await patch(parent.id, { slug: "new-path" })).status).toBe(200);
    expect(await entry("/en/old-path")).toBeUndefined();
    expect(await entry("/en/new-path")).toHaveLength(1);
    expect(await records()).not.toContain("/en/old-path");
  });

  it("never serves more than 99% to variants when two splits are saved at the same moment", async () => {
    const parent = await create({ slug: "race" });
    const a = await create({ slug: "race--a", _abVariantOf: parent.id, _abPassPercentage: 1 });
    const b = await create({ slug: "race--b", _abVariantOf: parent.id, _abPassPercentage: 1 });
    await Promise.all([
      patch(a.id, { _abPassPercentage: 60 }),
      patch(b.id, { _abPassPercentage: 60 }),
    ]);
    const total = ((await entry("/en/race")) ?? []).reduce(
      (sum, variant) => sum + variant.passPercentage,
      0
    );
    expect(total).toBeLessThanOrEqual(99);
  });
});

describe("when the original page goes away", () => {
  it("unpublishing it unpublishes its variants and clears its manifest entries", async () => {
    const parent = await create({ slug: "unpublish" });
    const variant = await create({
      slug: "unpublish--a",
      _abVariantOf: parent.id,
      _abPassPercentage: 10,
    });
    expect(await entry("/en/unpublish")).toHaveLength(1);
    expect((await patch(parent.id, { _status: "draft" })).status).toBe(200);
    expect((await read(parent.id, false))._status).toBe("draft");
    expect((await read(variant.id, false))._status).toBe("draft");
    expect(await entry("/en/unpublish")).toBeUndefined();
    expect(await entry("/de/unpublish")).toBeUndefined();
  });

  it("deleting it deletes its variants, manifest entries and experiment records", async () => {
    const parent = await create({ slug: "gone" });
    const a = await create({ slug: "gone--a", _abVariantOf: parent.id, _abPassPercentage: 10 });
    const b = await create(
      { slug: "gone--b", _abVariantOf: parent.id, _abPassPercentage: 10 },
      true
    );
    expect(await records()).toContain("/en/gone");
    const response = await booted.request(`/pages/${parent.id}`, {
      method: "DELETE",
      headers: admin,
    });
    expect(response.status).toBe(200);
    expect(await exists(a.id)).toBe(false);
    expect(await exists(b.id)).toBe(false);
    expect(await entry("/en/gone")).toBeUndefined();
    expect(await entry("/de/gone")).toBeUndefined();
    expect(await records()).not.toContain("/en/gone");
  });

  it("deleting a variant removes it from the manifest", async () => {
    const parent = await create({ slug: "one-left" });
    const a = await create({ slug: "one-left--a", _abVariantOf: parent.id, _abPassPercentage: 10 });
    await create({ slug: "one-left--b", _abVariantOf: parent.id, _abPassPercentage: 10 });
    await booted.request(`/pages/${a.id}`, { method: "DELETE", headers: admin });
    expect((await entry("/en/one-left"))?.map((variant) => variant.bucket)).toEqual([
      "one-left--b",
    ]);
  });
});
