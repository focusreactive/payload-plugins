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
let editorId: number;
let otherEditorId: number;

const enqueue = (headers: Headers, ids: number[]) =>
  booted.request(
    "/translator/enqueue",
    json(
      { source_lng: "en", target_lng: "de", collection_slug: "posts", collection_id: ids },
      headers
    )
  );

const cancel = (headers: Headers, ids: number[]) =>
  booted.request("/translator/cancel", json({ ids }, headers, "DELETE"));

const cancelCollection = (headers: Headers) =>
  booted.request(
    "/translator/cancel-by-collection",
    json({ collection_slug: "posts" }, headers, "DELETE")
  );

const jobIds = async () => (await translatorJobs(booted.payload)).map((job) => job.id);

const queuedJobFor = async (headers: Headers, postId: number) => {
  expect((await enqueue(headers, [postId])).status).toBe(200);
  const job = (await translatorJobs(booted.payload)).find(
    (candidate) => String(candidate.input.collection_id) === String(postId)
  );
  if (!job) throw new Error(`no job for post ${postId}`);
  return job.id;
};

const deletePost = (id: number) =>
  booted.payload.delete({ collection: "posts" as never, id, overrideAccess: true });

beforeAll(async () => {
  booted = await boot();
  const { payload } = booted;
  await createUser(payload, "admin@test.local", ["admin"]);
  editorId = (await createUser(payload, "editor@test.local", ["editor"])).id as number;
  otherEditorId = (await createUser(payload, "other@test.local", ["editor"])).id as number;
  admin = await login(booted, "users", "admin@test.local");
  editor = await login(booted, "users", "editor@test.local");
});

afterAll(async () => {
  await booted?.cleanup();
});

beforeEach(async () => {
  provider.calls = 0;
  const queued = await jobIds();
  if (queued.length > 0) expect((await cancel(admin, queued)).status).toBe(204);
});

describe("a collection the plugin does not manage", () => {
  const attempts = (slug: string) => ({
    "POST /enqueue": () =>
      booted.request(
        "/translator/enqueue",
        json(
          { source_lng: "en", target_lng: "de", collection_slug: slug, collection_id: [1] },
          admin
        )
      ),
    "POST /enqueue select_all": () =>
      booted.request(
        "/translator/enqueue",
        json(
          {
            source_lng: "en",
            target_lng: "de",
            collection_slug: slug,
            collection_id: [1],
            select_all: true,
          },
          admin
        )
      ),
    "DELETE /cancel-by-collection": () =>
      booted.request(
        "/translator/cancel-by-collection",
        json({ collection_slug: slug }, admin, "DELETE")
      ),
    "GET /document": () => booted.request(`/translator/document/${slug}/1`, { headers: admin }),
    "GET /collection": () => booted.request(`/translator/collection/${slug}`, { headers: admin }),
    "GET /stale": () => booted.request(`/translator/stale/${slug}/1`, { headers: admin }),
    "POST /stale/dismiss": () =>
      booted.request(
        "/translator/stale/dismiss",
        json({ collection_slug: slug, collection_id: 1, target_lng: "de" }, admin)
      ),
    "POST /field": () =>
      booted.request(
        "/translator/field",
        json(
          {
            collection_slug: slug,
            doc_id: 1,
            field_path: "email",
            source_lng: "en",
            target_lng: "de",
          },
          admin
        )
      ),
  });

  it.each(["users", "customers", "translator-provenance"])(
    "is refused on every endpoint that names one: %s",
    async (slug) => {
      for (const [name, send] of Object.entries(attempts(slug))) {
        expect((await send()).status, name).toBe(400);
      }
      expect(await jobIds()).toEqual([]);
      expect(provider.calls).toBe(0);
    }
  );
});

describe("documents named in one request", () => {
  it("are refused whole and queue nothing when one of them is not the caller's to translate", async () => {
    const readable = await createPost(booted.payload, editorId, "Readable");
    const unreadable = await createPost(booted.payload, otherEditorId, "Unreadable");

    expect((await enqueue(editor, [readable.id, unreadable.id])).status).toBe(403);
    expect(await jobIds()).toEqual([]);
  });

  it("cancel nothing when one of the jobs is not the caller's to cancel", async () => {
    const own = await createPost(booted.payload, editorId, "Own job");
    const foreign = await createPost(booted.payload, otherEditorId, "Foreign job");
    const ownJob = await queuedJobFor(editor, own.id);
    const foreignJob = await queuedJobFor(admin, foreign.id);

    expect((await cancel(editor, [ownJob, foreignJob])).status).toBe(403);
    expect(await jobIds()).toEqual(expect.arrayContaining([ownJob, foreignJob]));
    expect(await jobIds()).toHaveLength(2);
  });
});

describe("a job id", () => {
  it("that belongs to no translation job is not found and runs nothing", async () => {
    const response = await booted.request("/translator/run", json({ id: 987_654 }, admin));

    expect(response.status).toBe(404);
    expect(provider.calls).toBe(0);
  });
});

describe("staleness of a locale the project does not have", () => {
  it("cannot be dismissed", async () => {
    const post = await createPost(booted.payload, editorId, "Locales");

    const response = await booted.request(
      "/translator/stale/dismiss",
      json({ collection_slug: "posts", collection_id: post.id, target_lng: "xx" }, editor)
    );

    expect(response.status).toBe(400);
  });
});

describe("a queued job whose document was deleted", () => {
  it("is cancelled by its requester", async () => {
    const post = await createPost(booted.payload, editorId, "Deleted");
    const job = await queuedJobFor(editor, post.id);
    await deletePost(post.id);

    expect((await cancel(editor, [job])).status).toBe(204);
    expect(await jobIds()).toEqual([]);
  });

  it("is cancelled with the rest of its collection", async () => {
    const post = await createPost(booted.payload, editorId, "Deleted in bulk");
    await queuedJobFor(editor, post.id);
    await deletePost(post.id);

    expect(await (await cancelCollection(editor)).json()).toEqual({ data: { cancelled: 1 } });
    expect(await jobIds()).toEqual([]);
  });

  it("is not cancelled by a user who neither queued it nor manages jobs", async () => {
    const post = await createPost(booted.payload, editorId, "Deleted, not theirs");
    const job = await queuedJobFor(editor, post.id);
    await deletePost(post.id);
    const other = await login(booted, "users", "other@test.local");

    expect((await cancel(other, [job])).status).toBe(403);
    expect(await jobIds()).toEqual([job]);
  });

  it("is not run", async () => {
    const post = await createPost(booted.payload, editorId, "Deleted, run");
    const job = await queuedJobFor(editor, post.id);
    await deletePost(post.id);

    expect((await booted.request("/translator/run", json({ id: job }, admin))).status).toBe(404);
    expect(provider.calls).toBe(0);
  });
});
