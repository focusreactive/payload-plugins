import type { PayloadRequest } from "payload";

import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types";

export type RunConfig = {
  managed: ManagedDocuments;
  mayManageJobs(req: PayloadRequest): Promise<boolean>;
};
