import type { PayloadRequest } from "payload";

import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";

export type RetryConfig = {
  managed: ManagedDocuments;
  mayManageJobs(req: PayloadRequest): Promise<boolean>;
};

export type CollectionRetryConfig = RetryConfig & {
  failedWindowMs: number;
  maxDocumentsPerRequest: number;
};
