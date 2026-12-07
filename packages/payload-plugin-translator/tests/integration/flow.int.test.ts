import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  boot,
  type Booted,
  createPost,
  createUser,
  json,
  login,
  MAX_DOCUMENTS_PER_REQUEST,
  provider,
  readPost,
  translatorJobs,
} from "../support/fixture.js";

type Headers = Record<string, string>;

let booted: Booted;
let admin: Headers;
let editor: Headers;
let translator: Headers;
let editorId: number;
let translatorId: number;

const enqueue = (headers: Headers, ids: number[], extra: Record<string, unknown> = {}) =>
  booted.request(
    "/translator/enqueue",
    json(
      {
        source_lng: "en",
        target_lng: "de",
        collection_slug: "posts",
        collection_id: ids,
        ...extra,
      },
      headers
    )
  );

const run = (headers: Headers, id: number) =>
  booted.request("/translator/run", json({ id }, headers));

const jobFor = async (postId: number) => {
  const job = (await translatorJobs(booted.payload)).find(
    (candidate) => String(candidate.input.collection_id) === String(postId)
  );
  if (!job) throw new Error(`no job for post ${postId}`);
  return job;
};

const setJob = (id: number, data: Record<string, unknown>) =>
  booted.payload.update({
    collection: "payload-jobs" as never,
    id,
    data: data as never,
    overrideAccess: true,
  });

beforeAll(async () => {
  booted = await boot();
  const { payload } = booted;
  await createUser(payload, "admin@test.local", ["admin"]);
  editorId = (await createUser(payload, "editor@test.local", ["editor"])).id as number;
  translatorId = (await createUser(payload, "translator@test.local", ["translator"])).id as number;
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

describe("a translation the requester may make", () => {
  it("is queued with its requester, runs as them and records its provenance", async () => {
    const post = await createPost(booted.payload, editorId, "Hello");

    expect((await enqueue(editor, [post.id])).status).toBe(200);
    const job = await jobFor(post.id);
    expect(job.input).toMatchObject({ requester_id: editorId, requester_collection: "users" });

    expect((await run(editor, job.id)).status).toBe(204);

    expect((await readPost(booted.payload, post.id, "de")).title).toBe("[de] Hello");
    expect(provider.calls).toBeGreaterThan(0);
    const stale = await booted.request(`/translator/stale/posts/${post.id}`, { headers: editor });
    expect(await stale.json()).toMatchObject({
      data: { locales: [{ target_lng: "de", source_lng: "en", is_stale: false }] },
    });
  });

  it("publishes the target locale only for a holder of the publish capability", async () => {
    const post = await createPost(booted.payload, editorId, "Publish");

    expect((await enqueue(editor, [post.id], { publish_on_translation: true })).status).toBe(403);
    expect((await enqueue(admin, [post.id], { publish_on_translation: true })).status).toBe(200);
    expect((await run(admin, (await jobFor(post.id)).id)).status).toBe(204);

    const published = (await booted.payload.findByID({
      collection: "posts" as never,
      id: post.id,
      locale: "de",
      draft: false,
      fallbackLocale: false as never,
      overrideAccess: true,
    })) as { title?: string };
    expect(published.title).toBe("[de] Publish");
  });
});

describe("a queued job re-checks its requester when it runs", () => {
  it("writes nothing once the requester has lost the capability", async () => {
    const post = await createPost(booted.payload, translatorId, "Demoted");
    expect((await enqueue(translator, [post.id])).status).toBe(200);
    const job = await jobFor(post.id);

    await booted.payload.update({
      collection: "users",
      id: translatorId,
      data: { roles: ["viewer"] } as never,
      overrideAccess: true,
    });
    await run(admin, job.id);
    await booted.payload.update({
      collection: "users",
      id: translatorId,
      data: { roles: ["translator"] } as never,
      overrideAccess: true,
    });

    expect((await readPost(booted.payload, post.id, "de")).title ?? null).toBeNull();
    expect(provider.calls).toBe(0);
  });

  it("writes nothing for a job that names no requester, instead of writing with access off", async () => {
    const post = await createPost(booted.payload, editorId, "Nobody");
    expect((await enqueue(editor, [post.id])).status).toBe(200);
    const job = await jobFor(post.id);
    await setJob(job.id, {
      input: { ...job.input, requester_id: null, requester_collection: null },
    });

    await run(admin, job.id);

    expect((await readPost(booted.payload, post.id, "de")).title ?? null).toBeNull();
    expect(provider.calls).toBe(0);
  });

  it("does not revive a job that has given up, so its budget is not spent again", async () => {
    const post = await createPost(booted.payload, editorId, "GaveUp");
    expect((await enqueue(editor, [post.id])).status).toBe(200);
    const job = await jobFor(post.id);
    await setJob(job.id, { hasError: true });

    expect((await run(admin, job.id)).status).toBe(404);
    expect(provider.calls).toBe(0);
  });
});

describe("acting on jobs", () => {
  it("lets only the requester or a job manager run or cancel a job", async () => {
    const post = await createPost(booted.payload, editorId, "Shared");
    await booted.payload.update({
      collection: "users",
      id: translatorId,
      data: { roles: ["translator", "editor"] } as never,
      overrideAccess: true,
    });
    const coEditor = await login(booted, "users", "translator@test.local");
    expect((await enqueue(editor, [post.id])).status).toBe(200);
    const job = await jobFor(post.id);

    expect((await run(coEditor, job.id)).status).toBe(404);
    const cancelled = await booted.request(
      "/translator/cancel",
      json({ ids: [job.id] }, coEditor, "DELETE")
    );
    expect(cancelled.status).toBe(403);

    const byAdmin = await booted.request(
      "/translator/cancel",
      json({ ids: [job.id] }, admin, "DELETE")
    );
    expect(byAdmin.status).toBe(204);
    expect((await translatorJobs(booted.payload)).some((row) => row.id === job.id)).toBe(false);
    await booted.payload.update({
      collection: "users",
      id: translatorId,
      data: { roles: ["translator"] } as never,
      overrideAccess: true,
    });
  });
});

describe("how much one request may queue", () => {
  it("needs translateInBulk for more than one document", async () => {
    const first = await createPost(booted.payload, translatorId, "One");
    const second = await createPost(booted.payload, translatorId, "Two");

    expect((await enqueue(translator, [first.id, second.id])).status).toBe(403);
    expect((await enqueue(translator, [first.id], { select_all: true })).status).toBe(403);
  });

  it("refuses more named documents than maxDocumentsPerRequest", async () => {
    const ids = Array.from({ length: MAX_DOCUMENTS_PER_REQUEST + 1 }, (_, index) => index + 1);

    expect((await enqueue(editor, ids)).status).toBe(400);
  });

  it("refuses a select-all that would reach more than maxDocumentsPerRequest", async () => {
    const before = (await translatorJobs(booted.payload)).length;
    const anyOwn = await createPost(booted.payload, editorId, "Many");
    for (let index = 0; index < MAX_DOCUMENTS_PER_REQUEST; index += 1) {
      await createPost(booted.payload, editorId, `Many${index}`);
    }

    const response = await enqueue(editor, [anyOwn.id], { select_all: true });

    expect(response.status).toBe(400);
    expect((await translatorJobs(booted.payload)).length).toBe(before);
  });
});
