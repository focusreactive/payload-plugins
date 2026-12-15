import type { CollectionSlug, Payload } from "payload";

import { RUNS } from "./probe";

export type RunKey = { handle: string; targetLng: string };

export const RETRYABLE_OUTCOMES = ["failed", "abandoned"];

const CLEARED_BY_REQUEUE = {
  startedAt: null,
  settledAt: null,
  outcome: null,
  error: null,
  attempts: null,
};

export async function recordRequeued(
  payload: Payload,
  handle: string,
  bound: string
): Promise<RunKey[] | null> {
  const result = await payload.db.updateMany({
    req: {},
    collection: RUNS as CollectionSlug,
    where: {
      and: [
        { handle: { equals: handle } },
        { outcome: { in: RETRYABLE_OUTCOMES } },
        { settledAt: { less_than_equal: bound } },
      ],
    },
    data: CLEARED_BY_REQUEUE,
    returning: true,
  });
  if (result === null) return null;
  return result.map((row: { handle: string; targetLng: string }) => {
    return { handle: row.handle, targetLng: row.targetLng };
  });
}
