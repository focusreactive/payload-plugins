import type { PayloadRequest } from "payload";

import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";

export type RunConfig = {
  managed: ManagedDocuments;
  mayManageJobs(req: PayloadRequest): Promise<boolean>;
};
