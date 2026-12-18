import type { Payload, Where } from "payload";

import { JOBS_COLLECTION } from "../config";
import { type RequestScope, freshReq } from "../../../../shared/payload/RequestScope.shapes";
import type { PayloadJob } from "./types";

export function ownJobs(workflowName: string): Where {
  return { workflowSlug: { equals: workflowName } };
}

export async function findOwnJobs(
  payload: Payload,
  workflowName: string,
  where: Where,
  scope: RequestScope = {}
): Promise<PayloadJob[]> {
  // security-allow local-api: Payload's jobs collection, narrowed by ownJobs() to the jobs this plugin queued
  const response = await payload.find({
    req: freshReq(scope),
    collection: JOBS_COLLECTION,
    depth: 0,
    pagination: false,
    where: { and: [ownJobs(workflowName), where] },
  });

  return response.docs as PayloadJob[];
}
