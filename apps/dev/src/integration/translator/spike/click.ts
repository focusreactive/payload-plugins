import { putBackChunk, type HandleOutcome, type PhaseMs } from "./putBackChunk";
import { RETRYABLE_OUTCOMES } from "./requeue";
import { findByDocuments, retryableRun } from "./retryable";
import { RUNS } from "./probe";
import type { RunRow, World } from "./world";

const PAGE = 500;
const EXAMINED_AT_MOST = 1500;
const READ_CHUNK = 50;
const CHUNK = 25;
const FAILED_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

export type Click = {
  runs: number;
  totalMs: number;
  phases: PhaseMs & { plan: number };
  windows: number[];
  outcomes: HandleOutcome[];
};

async function candidatePage(world: World, page: number) {
  const since = new Date(Date.now() - FAILED_WINDOW_MS).toISOString();
  const found = await world.payload.find({
    collection: RUNS as "docs",
    depth: 0,
    limit: PAGE,
    page,
    sort: "-settledAt",
    overrideAccess: true,
    where: {
      and: [
        { collectionSlug: { equals: "docs" } },
        { outcome: { in: RETRYABLE_OUTCOMES } },
        { settledAt: { greater_than: since } },
      ],
    },
  });
  return { rows: found.docs as unknown as RunRow[], hasNextPage: found.hasNextPage };
}

export async function planRetryable(world: World, cap: number): Promise<string[]> {
  const seen = new Set<string>();
  const accepted: string[] = [];
  for (let page = 1; ; page++) {
    const { rows, hasNextPage } = await candidatePage(world, page);
    const fresh = [...new Set(rows.map((row) => row.collectionId))].filter((id) => !seen.has(id));
    for (const id of fresh) seen.add(id);
    for (let start = 0; start < fresh.length; start += READ_CHUNK) {
      const chunk = fresh.slice(start, start + READ_CHUNK);
      const all = await findByDocuments(world, chunk);
      for (const docId of chunk) {
        const verdict = retryableRun(
          docId,
          all.filter((row) => row.collectionId === docId)
        );
        if (verdict.kind === "retryable") accepted.push(docId);
      }
    }
    if (accepted.length > cap || seen.size >= EXAMINED_AT_MOST || !hasNextPage) break;
  }
  return accepted.slice(0, cap);
}

export async function click(world: World, cap: number): Promise<Click> {
  const started = performance.now();
  const docIds = await planRetryable(world, cap);
  const plan = performance.now() - started;

  const phases = { plan, recheck: 0, reopen: 0, requeue: 0, verify: 0 };
  const outcomes: HandleOutcome[] = [];
  for (let start = 0; start < docIds.length; start += CHUNK) {
    const done = await putBackChunk(world, docIds.slice(start, start + CHUNK));
    outcomes.push(...done.outcomes);
    for (const phase of ["recheck", "reopen", "requeue", "verify"] as const) {
      phases[phase] += done.phases[phase];
    }
  }
  return {
    runs: docIds.length,
    totalMs: performance.now() - started,
    phases,
    windows: outcomes.flatMap((one) => (one.windowMs === null ? [] : [one.windowMs])),
    outcomes,
  };
}
