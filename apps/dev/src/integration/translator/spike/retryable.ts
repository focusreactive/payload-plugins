import { RETRYABLE_OUTCOMES, type RunKey } from "./requeue";
import { runRows, type RunRow, type World } from "./world";

export type Verdict =
  | { kind: "retryable"; handle: string; bound: string; expected: RunKey[]; docId: string }
  | { kind: "live" | "not_retryable"; docId: string };

const isLive = (row: RunRow): boolean => {
  return row.settledAt === null;
};

const isOwed = (row: RunRow): boolean => {
  return RETRYABLE_OUTCOMES.includes(row.outcome ?? "");
};

function newestHandle(rows: readonly RunRow[]): string | undefined {
  return rows.reduce<RunRow | undefined>((latest, row) => {
    return latest === undefined || row.queuedAt > latest.queuedAt ? row : latest;
  }, undefined)?.handle;
}

export function retryableRun(docId: string, rows: readonly RunRow[]): Verdict {
  const handle = newestHandle(rows);
  const newest = rows.filter((row) => row.handle === handle);
  if (newest.some(isLive)) return { kind: "live", docId };
  if (newest.some((row) => row.outcome === "cancelled")) return { kind: "not_retryable", docId };
  const owed = newest.filter(isOwed);
  if (owed.length === 0 || handle === undefined) return { kind: "not_retryable", docId };
  const bound = owed.map((row) => row.settledAt ?? "").reduce((a, b) => (a > b ? a : b));
  return {
    kind: "retryable",
    handle,
    bound,
    docId,
    expected: owed.map((row) => ({ handle: row.handle, targetLng: row.targetLng })),
  };
}

export async function findByDocuments(world: World, docIds: readonly string[]): Promise<RunRow[]> {
  return await runRows(world, {
    and: [{ collectionSlug: { equals: "docs" } }, { collectionId: { in: [...docIds] } }],
  });
}

export async function recheck(world: World, docIds: readonly string[]): Promise<Verdict[]> {
  const rows = await findByDocuments(world, docIds);
  return docIds.map((docId) => {
    return retryableRun(
      docId,
      rows.filter((row) => row.collectionId === docId)
    );
  });
}

export type HealVerdict =
  | { kind: "go"; bound: string; expected: RunKey[] }
  | { kind: "live" | "not_retryable" };

export function healVerdict(handle: string, rows: readonly RunRow[]): HealVerdict {
  if (newestHandle(rows) !== handle) return { kind: "live" };
  if (rows.some((row) => row.handle !== handle && isLive(row))) return { kind: "live" };
  const mine = rows.filter((row) => row.handle === handle);
  if (mine.some((row) => row.outcome === "cancelled")) return { kind: "not_retryable" };
  const owed = mine.filter(isOwed);
  const bound = owed.map((row) => row.settledAt ?? "").reduce((a, b) => (a > b ? a : b), "");
  return {
    kind: "go",
    bound,
    expected: owed.map((row) => ({ handle: row.handle, targetLng: row.targetLng })),
  };
}
