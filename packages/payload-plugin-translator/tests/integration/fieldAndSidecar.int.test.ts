import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  boot,
  type Booted,
  createPost,
  createUser,
  json,
  login,
  provider,
  translatorJobs,
} from "../support/fixture.js";

type Headers = Record<string, string>;

let booted: Booted;
let admin: Headers;
let editor: Headers;
let translator: Headers;
let postId: number;
let articleId: number;

const field = (headers: Headers, body: Record<string, unknown>) =>
  booted.request(
    "/translator/field",
    json(
      {
        collection_slug: "posts",
        doc_id: postId,
        field_path: "title",
        source_lng: "en",
        target_lng: "de",
        ...body,
      },
      headers
    )
  );

beforeAll(async () => {
  booted = await boot();
  const { payload } = booted;
  await createUser(payload, "admin@test.local", ["admin"]);
  await createUser(payload, "editor@test.local", ["editor"]);
  const translatorUser = await createUser(payload, "translator@test.local", ["translator"]);
  postId = (await createPost(payload, translatorUser.id, "Field")).id;
  articleId = (
    (await payload.create({
      collection: "articles" as never,
      locale: "en",
      data: { title: "Article" } as never,
      overrideAccess: true,
    })) as { id: number }
  ).id;
  admin = await login(booted, "users", "admin@test.local");
  editor = await login(booted, "users", "editor@test.local");
  translator = await login(booted, "users", "translator@test.local");
});

afterAll(async () => {
  await booted?.cleanup();
});

beforeEach(() => {
  provider.calls = 0;
});

describe("translating one field", () => {
  it("translates a localized field the caller may write", async () => {
    const response = await field(translator, {});

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: { status: "translated", value: "[de] Field" },
    });
  });

  it("does not call the provider for a field that is not localized", async () => {
    const response = await field(translator, { field_path: "slug" });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ data: { status: "noop" } });
    expect(provider.calls).toBe(0);
  });

  it("refuses the same locale on both sides", async () => {
    expect((await field(translator, { target_lng: "en" })).status).toBe(400);
    expect(provider.calls).toBe(0);
  });

  it("refuses a document the caller may read but not write in the target locale", async () => {
    const response = await field(translator, { collection_slug: "articles", doc_id: articleId });

    expect(response.status).toBe(403);
    expect(provider.calls).toBe(0);
  });
});

describe("the provenance sidecar", () => {
  it("cannot be created, changed or deleted over REST, an admin included", async () => {
    await booted.payload.update({
      collection: "posts" as never,
      id: postId,
      locale: "en",
      data: { owner: null } as never,
      overrideAccess: true,
    });
    const queued = await booted.request(
      "/translator/enqueue",
      json(
        { source_lng: "en", target_lng: "de", collection_slug: "posts", collection_id: [postId] },
        admin
      )
    );
    expect(queued.status).toBe(200);
    const [job] = await translatorJobs(booted.payload);
    expect((await booted.request("/translator/run", json({ id: job?.id }, admin))).status).toBe(
      204
    );
    const { docs } = await booted.payload.find({
      collection: "translator-provenance" as never,
      overrideAccess: true,
    });
    const recordId = docs[0]?.id;
    expect(recordId).toBeDefined();

    const created = await booted.request(
      "/translator-provenance",
      json(
        {
          collectionSlug: "posts",
          documentId: "1",
          targetLocale: "fr",
          sourceLocale: "en",
          sourceFingerprint: "x",
          translatedAt: new Date().toISOString(),
        },
        admin
      )
    );
    const updated = await booted.request(
      `/translator-provenance/${recordId}`,
      json({ dismissedFingerprint: "forged" }, admin, "PATCH")
    );
    const deleted = await booted.request(`/translator-provenance/${recordId}`, {
      method: "DELETE",
      headers: admin,
    });

    expect([created.status, updated.status, deleted.status]).toEqual([403, 403, 403]);
  });

  it("lets only a user who may write the target locale dismiss staleness", async () => {
    const dismiss = (headers: Headers) =>
      booted.request(
        "/translator/stale/dismiss",
        json({ collection_slug: "posts", collection_id: postId, target_lng: "de" }, headers)
      );

    expect((await dismiss(editor)).status).toBe(403);
    expect((await dismiss(admin)).status).toBe(200);
  });
});

describe("auto-translate", () => {
  it("queues as the admin-panel user who saved the source", async () => {
    const response = await booted.request(
      `/articles/${articleId}?locale=en`,
      json({ title: "Edited by an editor" }, editor, "PATCH")
    );
    expect(response.status).toBe(200);

    const job = (await translatorJobs(booted.payload)).find(
      (row) => String(row.input.collection_id) === String(articleId)
    );
    expect(job?.input).toMatchObject({ requester_collection: "users" });
  });

  it("queues nothing for a change made without a user", async () => {
    const before = (await translatorJobs(booted.payload)).length;

    await booted.payload.update({
      collection: "articles" as never,
      id: articleId,
      locale: "en",
      data: { title: "Edited by a script" } as never,
      overrideAccess: true,
    });

    expect((await translatorJobs(booted.payload)).length).toBe(before);
  });
});
