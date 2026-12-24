import { createPayloadJobsRunner } from "@focus-reactive/payload-plugin-translator";
import type { TaskRunner } from "@focus-reactive/payload-plugin-translator/runner";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootTestPayload, type TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

const DRAIN = 4;
const JOBS = "payload-jobs";
const RUNS = "translator-runs";

type Editor = { id: string | number; collection: string };
type LocaleRun = { locale: string; run: { status: string } | null };

let ctx: TestPayload;
let editor: Editor;
let broken = new Set<string>();
let queueGoesAwayAfterOpening = false;

type TaskRunnerProvider = ReturnType<typeof createPayloadJobsRunner>;

const real = createPayloadJobsRunner({ autoRun: false, retries: { attempts: 0 } });

const provider: TaskRunnerProvider = Object.create(real, {
  create: {
    value: (...args: Parameters<TaskRunnerProvider["create"]>): TaskRunner => {
      const runner = real.create(...args);
      return Object.assign(Object.create(runner), {
        retry: async (...given: Parameters<NonNullable<TaskRunner["retry"]>>) => {
          const answers = await runner.retry?.(...given);
          if (queueGoesAwayAfterOpening) throw new Error("the queue went away");
          return answers;
        },
      });
    },
  },
});

const boot = async () => {
  broken = new Set();
  ctx = await bootTestPayload({
    runner: provider,
    transactions: true,
    onTranslate: (targetLng) => {
      if (broken.has(targetLng)) throw new Error("provider down");
    },
  });
  editor = {
    ...(await ctx.payload.create({
      collection: "users",
      data: { email: "retry-failed@test.dev", password: "pw123456" } as never,
    })),
    collection: "users",
  };
};

const drain = async () => {
  for (let pass = 0; pass < DRAIN; pass++) {
    await ctx.payload.jobs.run({ queue: "translations" });
  }
};

const translated = async (title: string, targets: string[], failing: string[]) => {
  const made = await ctx.payload.create({
    collection: "docs",
    locale: "en",
    data: { _status: "published", title, note: "A note" },
  });
  const id = String(made.id);
  broken = new Set(failing);
  await callEndpoint(ctx.payload, "post", "/translator/enqueue", {
    user: editor as never,
    body: {
      target_lng: targets,
      collection_slug: "docs",
      collection_id: [id],
      publish_on_translation: false,
    },
  });
  await drain();
  broken = new Set();
  return id;
};

const rowOf = async (id: string, targetLng: string) => {
  const found = await ctx.payload.find({
    collection: RUNS,
    depth: 0,
    pagination: false,
    overrideAccess: true,
    where: { and: [{ collectionId: { equals: id } }, { targetLng: { equals: targetLng } }] },
  });
  return found.docs[0] as unknown as Record<string, unknown>;
};

const jobOfRun = async (handle: string) => {
  const found = await ctx.payload.find({
    collection: JOBS,
    where: { "input.handle": { equals: handle } },
    pagination: false,
  });
  return found.docs[0] as unknown as Record<string, unknown>;
};

const localeRuns = async (id: string) => {
  const res = await callEndpoint(
    ctx.payload,
    "get",
    "/translator/document-state/:collection_slug/:collection_id",
    { user: editor as never, routeParams: { collection_slug: "docs", collection_id: id } }
  );
  const { locales } = (res.data as { data: { locales: LocaleRun[] } }).data;
  return Object.fromEntries(locales.map((one) => [one.locale, one.run?.status ?? null]));
};

const retryDocument = (id: string) => {
  return callEndpoint(ctx.payload, "post", "/translator/retry/:collection_slug/:collection_id", {
    user: editor as never,
    routeParams: { collection_slug: "docs", collection_id: id },
  });
};

const retryCollection = () => {
  return callEndpoint(ctx.payload, "post", "/translator/retry/:collection_slug", {
    user: editor as never,
    routeParams: { collection_slug: "docs" },
  });
};

const wasStopped = { hasError: true, processing: false };
const isOpen = { hasError: false, processing: false };

beforeAll(() => boot(), 120_000);
afterAll(async () => {
  await ctx?.cleanup();
});

describe("a failed run put back on the queue, on a real database", () => {
  it("opens the job through the document route without executing anything, and keeps the delivered locale", async () => {
    const id = await translated("Retried alone", ["de", "fr"], ["fr"]);
    const failed = await rowOf(id, "fr");
    expect(failed).toMatchObject({ outcome: "failed" });
    expect(await rowOf(id, "de")).toMatchObject({ outcome: "delivered" });
    expect(await jobOfRun(String(failed.handle))).toMatchObject(wasStopped);
    const before = ctx.translateCount();

    const response = await retryDocument(id);

    expect(response.status).toBe(204);
    expect(ctx.translateCount(), "the request only reopens the job").toBe(before);
    const job = await jobOfRun(String(failed.handle));
    expect(job).toMatchObject(isOpen);
    expect(job.completedAt ?? null).toBeNull();
    expect(await rowOf(id, "fr")).toMatchObject({ outcome: null, settledAt: null });
    expect(await rowOf(id, "de")).toMatchObject({ outcome: "delivered" });
    expect(await localeRuns(id)).toMatchObject({ fr: "queued" });

    await drain();

    expect(ctx.translateCount() - before, "only the failed locale is translated").toBe(1);
    expect(await rowOf(id, "fr")).toMatchObject({ outcome: "delivered", handle: failed.handle });
  });

  it("opens the failed run and only that one through the collection route", async () => {
    const failedId = await translated("Collection retry, failed", ["de"], ["de"]);
    const deliveredId = await translated("Collection retry, delivered", ["de"], []);
    const failedHandle = String((await rowOf(failedId, "de")).handle);
    const before = ctx.translateCount();

    const response = await retryCollection();

    expect(response.status).toBe(200);
    expect(response.data).toEqual({ data: { queued: 1, skipped: 0, more: false } });
    expect(ctx.translateCount(), "the request only reopens the job").toBe(before);
    expect(await jobOfRun(failedHandle)).toMatchObject(isOpen);
    expect(await rowOf(failedId, "de")).toMatchObject({ outcome: null });
    expect(await rowOf(deliveredId, "de")).toMatchObject({ outcome: "delivered" });

    await drain();

    expect(ctx.translateCount() - before).toBe(1);
    expect(await rowOf(failedId, "de")).toMatchObject({
      outcome: "delivered",
      handle: failedHandle,
    });
  });

  it("answers nothing queued when nothing is failed", async () => {
    const response = await retryCollection();

    expect(response.data).toEqual({ data: { queued: 0, skipped: 0, more: false } });
  });
});

describe("a retry that fails after the job was opened", () => {
  it("rolls back the job and the record together", async () => {
    const id = await translated("Rolled back", ["de"], ["de"]);
    const handle = String((await rowOf(id, "de")).handle);
    queueGoesAwayAfterOpening = true;

    const response = await retryDocument(id);
    queueGoesAwayAfterOpening = false;

    expect(response.status).toBe(500);
    expect(await jobOfRun(handle), "the job is stopped again").toMatchObject(wasStopped);
    expect(await rowOf(id, "de")).toMatchObject({ outcome: "failed" });
    expect(await localeRuns(id)).toMatchObject({ de: "failed" });
  });
});
