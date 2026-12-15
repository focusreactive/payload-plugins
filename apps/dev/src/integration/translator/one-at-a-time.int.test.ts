import { createPayloadJobsRunner } from "@focus-reactive/payload-plugin-translator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootTestPayload, CRON_BATCH_LIMIT } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

const QUEUE = "translations";
const ALREADY_RUNNING_STATUS = 429;

type RunResult = { jobStatus?: Record<string, unknown> };

type Job = {
  id: string | number;
  processing?: boolean;
  completedAt?: string | null;
  concurrencyKey?: string | null;
};

let ctx: TestPayload;
let firstId: string;
let secondId: string;
let firstRun: Promise<RunResult>;
let releaseFirst: (() => void) | undefined;

const handleFor = new Map<string, string>();

const runQueue = () => {
  return ctx.payload.jobs.run({ queue: QUEUE, limit: CRON_BATCH_LIMIT }) as Promise<RunResult>;
};

const createDoc = async (title: string) => {
  const doc = await ctx.payload.create({
    collection: "docs",
    locale: "en",
    data: { title, _status: "published" },
  });
  return String(doc.id);
};

const enqueue = async (id: string) => {
  const res = await callEndpoint(ctx.payload, "post", "/translator/enqueue", {
    body: {
      target_lng: ["de"],
      collection_slug: "docs",
      collection_id: [id],
      publish_on_translation: false,
    },
  });
  expect(res.status, "the enqueue endpoint rejected the request").toBe(200);
  const assignment = (res.data as { data: { assignments?: Array<{ handle: string }> } }).data
    .assignments?.[0];
  if (!assignment) throw new Error("enqueue returned no assignment handle");
  handleFor.set(id, assignment.handle);
};

const jobFor = async (documentId: string) => {
  const handle = handleFor.get(documentId);
  if (!handle) throw new Error(`no assignment handle recorded for document ${documentId}`);
  const { docs } = await ctx.payload.find({
    collection: "payload-jobs" as "pages",
    limit: 1,
    where: { "input.handle": { equals: handle } } as never,
  });
  const job = docs[0] as Job | undefined;
  if (!job) throw new Error(`no job found for document ${documentId}`);
  return job;
};

const runNow = (id: string) => {
  return callEndpoint(ctx.payload, "post", "/translator/run/:collection_slug/:collection_id", {
    routeParams: { collection_slug: "docs", collection_id: id },
  });
};

const expectStillQueued = async (id: string) => {
  const job = await jobFor(id);
  expect(job).toMatchObject({ processing: false });
  expect(job?.completedAt).toBeFalsy();
};

beforeAll(async () => {
  let reached: () => void;
  const held = new Promise<void>((resolve) => {
    reached = resolve;
  });
  ctx = await bootTestPayload({
    exclusiveQueue: true,
    runner: createPayloadJobsRunner({ autoRun: false, oneAtATime: true }),
    onTranslate: async () => {
      if (releaseFirst) return;
      reached();
      await new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
    },
  });

  [firstId, secondId] = await Promise.all([
    createDoc("First document"),
    createDoc("Second document"),
  ]);
  await enqueue(firstId);
  firstRun = runQueue();
  await Promise.race([
    held,
    firstRun.then(() => {
      throw new Error("the first job finished without reaching the hold");
    }),
  ]);
  await enqueue(secondId);
});

afterAll(async () => {
  releaseFirst?.();
  await firstRun?.catch(() => undefined);
  await ctx?.cleanup();
});

describe("with oneAtATime and the host's concurrency control on", () => {
  it("stores the queue name on every queued job as its concurrency key", async () => {
    const [first, second] = await Promise.all([jobFor(firstId), jobFor(secondId)]);

    expect([first?.concurrencyKey, second?.concurrencyKey]).toEqual([QUEUE, QUEUE]);
  });

  it("does not start a second job while one is running", async () => {
    const second = await jobFor(secondId);
    expect(second?.id).toBeDefined();

    const batch = await runQueue();

    expect(
      Object.keys(batch.jobStatus ?? {}),
      "second job started while the first was held"
    ).not.toContain(String(second?.id));
    await expectStillQueued(secondId);
  });

  it("answers Run now on a waiting job with already_running and leaves it queued", async () => {
    const answer = await runNow(secondId);

    expect(answer.status).toBe(ALREADY_RUNNING_STATUS);
    await expectStillQueued(secondId);
  });

  it("takes the next job once the running one has finished", async () => {
    const second = await jobFor(secondId);
    expect(releaseFirst).toBeDefined();
    releaseFirst?.();
    await firstRun;

    const batch = await runQueue();

    expect(Object.keys(batch.jobStatus ?? {})).toContain(String(second?.id));
    const [first, after] = await Promise.all([jobFor(firstId), jobFor(secondId)]);
    expect(first?.completedAt).toBeTruthy();
    expect(after?.completedAt).toBeTruthy();
  });
});
