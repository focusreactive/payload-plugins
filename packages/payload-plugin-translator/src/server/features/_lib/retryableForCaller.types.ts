import type { CollectionSlug, PayloadRequest } from "payload";

import type { RunRecordStore } from "../../modules/runs/index.js";

export type RetryableQuery = {
  req: PayloadRequest;
  collectionSlug: CollectionSlug;
  runs: RunRecordStore;
  mayManageJobs(req: PayloadRequest): Promise<boolean>;
  since: Date;
};
