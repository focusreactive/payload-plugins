import { createPayloadJobsRunner } from "@focus-reactive/payload-plugin-translator";
import type { AuthorisedHandle } from "@focus-reactive/payload-plugin-translator/runner";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { bootTestPayload, type TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

const JOBS = "payload-jobs";
const provider = createPayloadJobsRunner({ autoRun: false });

let ctx: TestPayload;

const asHandle = (handle: string) => {
  return handle as AuthorisedHandle;
};

const runner = () => {
  return provider.create(ctx.payload, {
    handler: vi.fn().mockResolvedValue(undefined),
    report: vi.fn(),
  });
};

async function queued(): Promise<{ handle: string; jobId: string | number }> {
  const made = await ctx.payload.create({
    collection: "docs",
    locale: "en",
    data: { _status: "published", title: "Reopen me", note: "A note" },
  });
  const res = await callEndpoint(ctx.payload, "post", "/translator/enqueue", {
    body: {
      target_lng: ["de"],
      collection_slug: "docs",
      collection_id: [String(made.id)],
      publish_on_translation: false,
    },
  });
  const [assignment] = (res.data as { data: { assignments: { handle: string }[] } }).data
    .assignments;
  const handle = assignment?.handle ?? "";
  const found = await ctx.payload.find({
    collection: JOBS,
    where: { "input.handle": { equals: handle } },
    pagination: false,
  });
  return { handle, jobId: (found.docs[0] as { id: string | number }).id };
}

const jobOf = async (id: string | number) => {
  return (await ctx.payload.findByID({ collection: JOBS, id })) as unknown as Record<
    string,
    unknown
  >;
};

const stop = (id: string | number, over: Record<string, unknown> = {}) => {
  return ctx.payload.update({
    collection: JOBS,
    id,
    data: { hasError: true, processing: false, ...over },
  });
};

beforeAll(async () => {
  ctx = await bootTestPayload({ runner: provider });
}, 120_000);
afterAll(async () => {
  await ctx?.cleanup();
});

describe("retry, on real payload-jobs rows", () => {
  it("opens a stopped job, and answers a second call that it is already open", async () => {
    const { handle, jobId } = await queued();
    await stop(jobId);

    expect(await runner().retry?.([asHandle(handle)])).toEqual([{ success: true }]);
    expect(await jobOf(jobId)).toMatchObject({ hasError: false, processing: false });
    expect(await runner().retry?.([asHandle(handle)])).toEqual([{ success: true }]);
  });

  it("opens a job Payload marked cancelled, with its second write", async () => {
    const { handle, jobId } = await queued();
    await ctx.payload.jobs.cancel({ where: { id: { equals: jobId } } });
    expect(await jobOf(jobId)).toMatchObject({ hasError: true });

    expect(await runner().retry?.([asHandle(handle)])).toEqual([{ success: true }]);
    expect(await jobOf(jobId)).toMatchObject({ hasError: false, processing: false });
  });

  it("leaves a claimed job, a completed job and an unknown handle alone", async () => {
    const claimed = await queued();
    await stop(claimed.jobId, { processing: true });
    const completed = await queued();
    await stop(completed.jobId, { completedAt: new Date().toISOString() });

    const answers = await runner().retry?.([
      asHandle(claimed.handle),
      asHandle(completed.handle),
      asHandle("00000000-0000-4000-8000-000000000000"),
    ]);

    expect(answers).toEqual([
      { success: false, error: "already_running" },
      { success: false, error: "already_completed" },
      { success: false, error: "not_found" },
    ]);
    expect(await jobOf(claimed.jobId)).toMatchObject({ processing: true, hasError: true });
    expect(await jobOf(completed.jobId)).toMatchObject({ hasError: true });
  });
});
