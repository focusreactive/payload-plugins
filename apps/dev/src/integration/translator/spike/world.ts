import { createPayloadJobsRunner } from "@focus-reactive/payload-plugin-translator";
import type { Payload, Where } from "payload";

import { bootTestPayload, type TestPayload } from "../bootTestPayload";
import { callEndpoint } from "../callEndpoint";
import { installProbe, JOBS, RUNS, type Probe } from "./probe";

export const QUEUE = "translations";
export const WORKFLOW = "translate_document_locales";

export type RunRow = {
  handle: string;
  collectionId: string;
  targetLng: string;
  queuedAt: string;
  startedAt: string | null;
  settledAt: string | null;
  outcome: string | null;
  publishOnTranslation: boolean;
};

export type JobRow = {
  id: string | number;
  hasError: boolean | null;
  processing: boolean | null;
  completedAt: string | null;
  totalTried: number | null;
  error: { cancelled?: boolean } | null;
  input: { handle?: string; locales?: string[] } | null;
};

export type ProviderControl = {
  failing: Set<string>;
  delayMs: number;
  calls: { lng: string; at: number; doneAt: number }[];
};

export type StagedRun = Run & { jobId: string | number };

export type World = {
  ctx: TestPayload;
  payload: Payload;
  probe: Probe;
  provider: ProviderControl;
};

export type Run = { docId: string; handle: string };

export function takenBy(result: { jobStatus?: Record<string, unknown> } | undefined): number {
  return Object.keys(result?.jobStatus ?? {}).length;
}

export const sleep = (ms: number): Promise<void> => {
  return new Promise((resolve) => setTimeout(resolve, ms));
};

export async function waitMicro(ms: number): Promise<void> {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

export async function inBatches<Item, Out>(
  items: readonly Item[],
  size: number,
  work: (item: Item) => Promise<Out>
): Promise<Out[]> {
  const out: Out[] = [];
  for (let start = 0; start < items.length; start += size) {
    out.push(...(await Promise.all(items.slice(start, start + size).map(work))));
  }
  return out;
}

export async function bootWorld(): Promise<World> {
  const provider: ProviderControl = { failing: new Set(), delayMs: 0, calls: [] };
  const ctx = await bootTestPayload({
    logger: { options: { level: "silent" } },
    runner: createPayloadJobsRunner({ autoRun: false, retries: { attempts: 0 } }),
    onTranslate: async (lng) => {
      const call = { lng, at: performance.now(), doneAt: 0 };
      provider.calls.push(call);
      try {
        if (provider.delayMs > 0) await sleep(provider.delayMs);
        if (provider.failing.has(lng)) throw new Error(`provider unavailable for ${lng}`);
      } finally {
        call.doneAt = performance.now();
      }
    },
  });
  return { ctx, payload: ctx.payload, probe: installProbe(ctx.payload), provider };
}

export async function makeDocs(world: World, count: number): Promise<string[]> {
  const numbers = Array.from({ length: count }, (_, index) => index);
  return await inBatches(numbers, 10, async (index) => {
    const made = await world.payload.create({
      collection: "docs",
      locale: "en",
      data: { _status: "published", title: `Spike document ${index}` },
    });
    return String(made.id);
  });
}

export async function enqueue(
  world: World,
  docIds: string[],
  locales: string[],
  publish = false
): Promise<Run[]> {
  const queued = await inBatches(docIds, 10, async (docId) => {
    const answer = await callEndpoint(world.payload, "post", "/translator/enqueue", {
      body: {
        target_lng: locales,
        collection_slug: "docs",
        collection_id: [docId],
        publish_on_translation: publish,
      },
    });
    const assignments = (answer.data as { data: { assignments?: { handle: string }[] } }).data
      .assignments;
    return assignments?.[0] ? [{ docId, handle: assignments[0].handle }] : [];
  });
  return queued.flat();
}

export async function runRows(world: World, where: Where): Promise<RunRow[]> {
  const found = await world.payload.find({
    collection: RUNS as "docs",
    depth: 0,
    pagination: false,
    overrideAccess: true,
    where,
  });
  return found.docs as unknown as RunRow[];
}

export async function rowsOfDoc(world: World, docId: string): Promise<RunRow[]> {
  return await runRows(world, { collectionId: { equals: docId } });
}

export async function rowsOfHandle(world: World, handle: string): Promise<RunRow[]> {
  return await runRows(world, { handle: { equals: handle } });
}

export async function jobsOf(world: World, where: Where): Promise<JobRow[]> {
  const found = await world.payload.find({
    req: {},
    collection: JOBS,
    depth: 0,
    pagination: false,
    where: { and: [{ workflowSlug: { equals: WORKFLOW } }, where] },
  });
  return found.docs as unknown as JobRow[];
}

export async function jobOfHandle(world: World, handle: string): Promise<JobRow | undefined> {
  const [job] = await jobsOf(world, { "input.handle": { equals: handle } });
  return job;
}

export async function openJobCount(world: World): Promise<number> {
  const open = await jobsOf(world, {
    and: [
      { hasError: { not_equals: true } },
      { processing: { equals: false } },
      { completedAt: { exists: false } },
    ],
  });
  return open.length;
}

export async function drain(world: World, where?: Where): Promise<number> {
  let taken = 0;
  for (;;) {
    const result = await world.payload.jobs.run({
      queue: QUEUE,
      limit: 50,
      ...(where ? { where } : {}),
    });
    const ran = takenBy(result);
    if (ran === 0) return taken;
    taken += ran;
  }
}

export const byHandle = (handles: string[]): Where => {
  return { "input.handle": { in: handles } };
};

export async function failWhileDraining(
  world: World,
  handles: string[],
  failing: string[]
): Promise<void> {
  world.provider.failing = new Set(failing);
  try {
    await drain(world, byHandle(handles));
  } finally {
    world.provider.failing = new Set();
  }
}

export async function runJob(world: World, jobId: string | number) {
  return await world.payload.jobs.run({ queue: QUEUE, limit: 1, where: { id: { equals: jobId } } });
}

export async function cancelDoc(world: World, docId: string) {
  return await callEndpoint(world.payload, "delete", "/translator/cancel", {
    body: { collection_slug: "docs", collection_id: [docId] },
  });
}

export async function failedRuns(
  world: World,
  docIds: string[],
  locales: string[],
  failing: string[]
): Promise<Run[]> {
  const runs = await enqueue(world, docIds, locales);
  await failWhileDraining(
    world,
    runs.map((run) => run.handle),
    failing
  );
  return runs;
}

export async function waitUntil(
  condition: () => Promise<boolean>,
  timeoutMs = 5000
): Promise<boolean> {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    if (await condition()) return true;
    await sleep(3);
  }
  return false;
}

async function stage(world: World, locales: string[], failing: string[]): Promise<StagedRun> {
  const [docId] = await makeDocs(world, 1);
  if (!docId) throw new Error("no document was made");
  const [run] =
    failing.length > 0
      ? await failedRuns(world, [docId], locales, failing)
      : await enqueue(world, [docId], locales);
  const job = run ? await jobOfHandle(world, run.handle) : undefined;
  if (!run || !job) throw new Error("the run was not staged");
  return { ...run, jobId: job.id };
}

export const failedRun = stage;

export async function queuedRun(world: World, locales: string[]): Promise<StagedRun> {
  return await stage(world, locales, []);
}

export function callsSince(world: World, since: number): number {
  return world.provider.calls.length - since;
}

export function mark(world: World): number {
  return world.provider.calls.length;
}

export function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function quantile(values: number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1);
  return sorted[Math.max(0, index)] ?? 0;
}

export function summarise(values: number[]): { p50Ms: number; p95Ms: number; maxMs: number } {
  return {
    p50Ms: round(quantile(values, 0.5)),
    p95Ms: round(quantile(values, 0.95)),
    maxMs: round(Math.max(...values)),
  };
}
