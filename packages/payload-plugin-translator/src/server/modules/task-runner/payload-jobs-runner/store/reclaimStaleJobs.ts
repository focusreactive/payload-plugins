import type { Payload } from "payload";

import { JOBS_COLLECTION } from "../config.js";
import { ownJobs } from "./findOwnJobs.js";

export async function reclaimStaleJobs(
  payload: Payload,
  workflowName: string,
  staleJobTimeoutMs: number
): Promise<number> {
  const cutoff = new Date(Date.now() - staleJobTimeoutMs).toISOString();
  // security-allow local-api: Payload's jobs collection, narrowed by ownJobs() to the jobs this plugin queued
  const result = await payload.update({
    collection: JOBS_COLLECTION,
    depth: 0,
    where: {
      and: [
        ownJobs(workflowName),
        { processing: { equals: true } },
        { completedAt: { exists: false } },
        { updatedAt: { less_than: cutoff } },
      ],
    },
    data: { processing: false },
  });
  return result.docs.length;
}
