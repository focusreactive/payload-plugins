import { createPayloadJobsRunner } from "@focus-reactive/payload-plugin-translator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { GlobalConfig } from "payload";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

let mayUpdate = true;

const header: GlobalConfig = {
  slug: "header",
  access: { read: () => true, update: () => mayUpdate },
  fields: [{ name: "title", type: "text", localized: true }],
};

let booted: TestPayload;

beforeAll(async () => {
  booted = await bootTestPayload({
    globals: [header],
    runner: createPayloadJobsRunner({ autoRun: false }),
  });
  await booted.payload.updateGlobal({
    slug: "header" as never,
    locale: "en" as never,
    data: { title: "Hello" } as never,
  });
});

afterAll(async () => {
  await booted.cleanup();
});

const deTitle = async () => {
  const doc = await booted.payload.findGlobal({
    slug: "header" as never,
    locale: "de" as never,
    fallbackLocale: false,
    depth: 0,
  });
  return (doc as { title?: string }).title ?? null;
};

const runRows = async () => {
  const { totalDocs } = await booted.payload.find({
    collection: "translator-runs" as "users",
    pagination: false,
  });
  return totalDocs;
};

const enqueue = async () => {
  return await callEndpoint(booted.payload, "post", "/translator/global/:global_slug/enqueue", {
    routeParams: { global_slug: "header" },
    body: { target_lng: ["de"] },
  });
};

describe("a user with no update right on a global, against a real Payload", () => {
  it("is refused on the enqueue route: nothing is queued and nothing is written", async () => {
    mayUpdate = false;

    const res = await enqueue();

    expect(res.data).toMatchObject({ data: { queued: 0, refused: true } });
    expect(await runRows()).toBe(0);
    expect(await deTitle()).toBeNull();
  });

  it("is refused on the dismiss route", async () => {
    mayUpdate = false;

    const res = await callEndpoint(
      booted.payload,
      "post",
      "/translator/global/:global_slug/stale/dismiss",
      { routeParams: { global_slug: "header" }, body: { target_lng: "de" } }
    );

    expect(res.status).toBe(403);
  });

  it("has a run refused by the worker's own write check when the right was revoked after queueing", async () => {
    mayUpdate = true;
    expect((await enqueue()).data).toMatchObject({ data: { queued: 1 } });
    expect(await runRows()).toBe(1);

    mayUpdate = false;
    await booted.payload.jobs.run({ queue: "translations", limit: 10 });

    expect(await deTitle()).toBeNull();
  });

  it("is refused on the run route", async () => {
    mayUpdate = false;

    const res = await callEndpoint(booted.payload, "post", "/translator/global/:global_slug/run", {
      routeParams: { global_slug: "header" },
    });

    expect(res.status).toBe(403);
  });
});
