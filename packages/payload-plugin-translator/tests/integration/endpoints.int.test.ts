import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  boot,
  type Booted,
  createCustomer,
  createPost,
  createUser,
  json,
  login,
  provider,
  translatorJobs,
} from "../support/fixture.js";

type Headers = Record<string, string>;

let booted: Booted;
let who: { anonymous: Headers; customer: Headers; viewer: Headers; translator: Headers };
let editorA: Headers;
let ownPost: number;
let foreignPost: number;
let jobId: number;

beforeAll(async () => {
  booted = await boot();
  const { payload } = booted;
  const a = await createUser(payload, "editor-a@test.local", ["editor"]);
  const b = await createUser(payload, "translator-b@test.local", ["translator"]);
  await createUser(payload, "viewer@test.local", ["viewer"]);
  await createCustomer(payload, "customer@test.local");
  ownPost = (await createPost(payload, b.id, "Own")).id;
  foreignPost = (await createPost(payload, a.id, "Foreign")).id;
  editorA = await login(booted, "users", "editor-a@test.local");
  who = {
    anonymous: {},
    customer: await login(booted, "customers", "customer@test.local"),
    viewer: await login(booted, "users", "viewer@test.local"),
    translator: await login(booted, "users", "translator-b@test.local"),
  };
  const queued = await booted.request(
    "/translator/enqueue",
    json(
      {
        source_lng: "en",
        target_lng: "de",
        collection_slug: "posts",
        collection_id: [foreignPost],
      },
      editorA
    )
  );
  expect(queued.status).toBe(200);
  jobId = (await translatorJobs(payload))[0]?.id as number;
});

afterAll(async () => {
  await booted?.cleanup();
});

const endpoints = () => [
  {
    name: "POST /enqueue",
    send: (headers: Headers) =>
      booted.request(
        "/translator/enqueue",
        json(
          {
            source_lng: "en",
            target_lng: "de",
            collection_slug: "posts",
            collection_id: [foreignPost],
          },
          headers
        )
      ),
  },
  {
    name: "POST /run",
    send: (headers: Headers) => booted.request("/translator/run", json({ id: jobId }, headers)),
  },
  {
    name: "DELETE /cancel",
    send: (headers: Headers) =>
      booted.request("/translator/cancel", json({ ids: [jobId] }, headers, "DELETE")),
  },
  {
    name: "POST /field",
    send: (headers: Headers) =>
      booted.request(
        "/translator/field",
        json(
          {
            collection_slug: "posts",
            doc_id: foreignPost,
            field_path: "title",
            source_lng: "en",
            target_lng: "de",
          },
          headers
        )
      ),
  },
  {
    name: "POST /stale/dismiss",
    send: (headers: Headers) =>
      booted.request(
        "/translator/stale/dismiss",
        json({ collection_slug: "posts", collection_id: foreignPost, target_lng: "de" }, headers)
      ),
  },
];

const readEndpoints = () => [
  {
    name: "GET /document",
    send: (headers: Headers) =>
      booted.request(`/translator/document/posts/${foreignPost}`, { headers }),
  },
  {
    name: "GET /collection",
    send: (headers: Headers) => booted.request("/translator/collection/posts", { headers }),
  },
  {
    name: "GET /stale",
    send: (headers: Headers) =>
      booted.request(`/translator/stale/posts/${foreignPost}`, { headers }),
  },
];

const bulkCancel = (headers: Headers) =>
  booted.request(
    "/translator/cancel-by-collection",
    json({ collection_slug: "posts" }, headers, "DELETE")
  );

const allEndpoints = () => [
  ...endpoints(),
  ...readEndpoints(),
  { name: "DELETE /cancel-by-collection", send: bulkCancel },
];

const expectEveryEndpointToRefuse = async (headers: Headers, status: number) => {
  const providerCalls = provider.calls;
  for (const endpoint of allEndpoints()) {
    expect((await endpoint.send(headers)).status, endpoint.name).toBe(status);
  }
  expect(provider.calls, "a refusal costs nothing at the provider").toBe(providerCalls);
  expect((await translatorJobs(booted.payload)).map((job) => job.id)).toEqual([jobId]);
};

describe("every translator endpoint refuses", () => {
  it("an anonymous caller", async () => {
    await expectEveryEndpointToRefuse(who.anonymous, 401);
  });

  it("a user of another auth collection", async () => {
    await expectEveryEndpointToRefuse(who.customer, 403);
  });

  it("an admin-panel user without the capability", async () => {
    await expectEveryEndpointToRefuse(who.viewer, 403);
  });

  it("a capability holder without the right on the document", async () => {
    const before = provider.calls;
    const statuses = Object.fromEntries(
      await Promise.all(
        endpoints().map(
          async (endpoint) => [endpoint.name, (await endpoint.send(who.translator)).status] as const
        )
      )
    );

    expect(statuses).toEqual({
      "POST /enqueue": 403,
      "POST /run": 404,
      "DELETE /cancel": 403,
      "POST /field": 404,
      "POST /stale/dismiss": 403,
    });
    expect(provider.calls, "a refusal costs nothing at the provider").toBe(before);
    expect((await translatorJobs(booted.payload)).map((job) => job.id)).toEqual([jobId]);
  });

  it("shows a capability holder nothing about a document they cannot read", async () => {
    const document = await readEndpoints()[0]!.send(who.translator);
    const collection = await readEndpoints()[1]!.send(who.translator);
    const stale = await readEndpoints()[2]!.send(who.translator);

    expect(await document.json()).toEqual({ data: [] });
    expect(((await collection.json()) as { data: { docs: unknown[] } }).data.docs).toEqual([]);
    expect(await stale.json()).toEqual({ data: { locales: [] } });
  });

  it("cancel-by-collection without translateInBulk, and leaves other people's jobs alone with it", async () => {
    expect((await bulkCancel(who.translator)).status).toBe(403);

    await createUser(booted.payload, "editor-c@test.local", ["editor"]);
    const editorC = await login(booted, "users", "editor-c@test.local");
    expect((await bulkCancel(editorC)).status).toBe(204);

    const [job] = await translatorJobs(booted.payload);
    expect(job?.id).toBe(jobId);
  });
});

describe("input is checked before anything runs", () => {
  it("refuses a body that is not JSON", async () => {
    const response = await booted.request("/translator/enqueue", {
      method: "POST",
      headers: { ...who.translator, "content-type": "text/plain" },
      body: "{}",
    });
    expect(response.status).toBe(415);
  });

  it("refuses malformed input with a generic message", async () => {
    const response = await booted.request(
      "/translator/enqueue",
      json({ collection_slug: "posts" }, who.translator)
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid input" });
  });

  it("refuses a collection the plugin does not manage", async () => {
    const response = await booted.request(
      "/translator/enqueue",
      json(
        { source_lng: "en", target_lng: "de", collection_slug: "users", collection_id: [1] },
        who.translator
      )
    );
    expect(response.status).toBe(400);
  });

  it("refuses more ids than one cancel may name", async () => {
    const ids = Array.from({ length: 101 }, (_, index) => index + 1);
    const response = await booted.request(
      "/translator/cancel",
      json({ ids }, who.translator, "DELETE")
    );
    expect(response.status).toBe(400);
  });

  it("refuses a field value larger than the cap, before the provider is called", async () => {
    await booted.payload.update({
      collection: "posts" as never,
      id: ownPost,
      locale: "en",
      data: { body: "x".repeat(300 * 1024) } as never,
      overrideAccess: true,
    });
    const before = provider.calls;
    const response = await booted.request(
      "/translator/field",
      json(
        {
          collection_slug: "posts",
          doc_id: ownPost,
          field_path: "body",
          source_lng: "en",
          target_lng: "de",
        },
        who.translator
      )
    );
    expect(response.status).toBe(413);
    expect(provider.calls).toBe(before);
  });
});

describe("the capabilities probe", () => {
  it("tells each user what they may do", async () => {
    const viewer = await booted.request("/translator/capabilities", { headers: who.viewer });
    const translator = await booted.request("/translator/capabilities", {
      headers: who.translator,
    });

    expect(await viewer.json()).toEqual({
      translate: false,
      translateInBulk: false,
      publish: false,
      manageJobs: false,
    });
    expect(await translator.json()).toEqual({
      translate: true,
      translateInBulk: false,
      publish: false,
      manageJobs: false,
    });
  });
});
