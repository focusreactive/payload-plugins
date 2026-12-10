import type { CollectionSlug, PayloadRequest } from "payload";

export type RunConfig = {
  availableCollections: ReadonlySet<string>;
  mayManageJobs(req: PayloadRequest): Promise<boolean>;
};
