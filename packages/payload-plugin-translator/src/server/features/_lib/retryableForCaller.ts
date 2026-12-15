import type { AuthorisedHandle } from "../../shared/access/authorised.js";
import {
  type RunRecord,
  assignmentsFromRows,
  newestRun,
  retryableRuns,
  runsOfDocuments,
} from "../../modules/runs/index.js";
import { authorisedToStart } from "../../shared/access/authorisedToStart.js";
import { visibleIds } from "../../shared/payload/collections.js";

import type { RetryableQuery } from "./retryableForCaller.types.js";

function byDocument(rows: readonly RunRecord[]): Map<string, RunRecord[]> {
  const grouped = new Map<string, RunRecord[]>();
  for (const row of rows) {
    const group = grouped.get(row.collectionId);
    if (group) group.push(row);
    else grouped.set(row.collectionId, [row]);
  }
  return grouped;
}

/**
 * Shared by the status count and the collection retry route, so the count is what "Retry failed"
 * puts back.
 */
export async function retryableForCaller(query: RetryableQuery): Promise<AuthorisedHandle[]> {
  const { req, collectionSlug, runs, mayManageJobs, since } = query;
  const failed = await runs.findRecentlyUndeliveredInCollection(collectionSlug, since);
  const candidates = [...new Set(failed.map((row) => row.collectionId))];
  if (candidates.length === 0) return [];

  const readable = await visibleIds(req.payload, collectionSlug, candidates, req.user);
  const read = await runsOfDocuments(
    runs,
    collectionSlug,
    candidates.filter((id) => readable.has(id))
  );

  const toRetry = [...byDocument(read.rows).values()]
    .filter((rows) => retryableRuns(rows).verdict === "retry")
    .flatMap((rows) => newestRun(rows));
  if (toRetry.length === 0) return [];

  const { authorised } = await authorisedToStart({
    req,
    mayManageJobs,
    runs: assignmentsFromRows(toRetry),
  });
  return authorised;
}
