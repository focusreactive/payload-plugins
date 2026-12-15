import type { Where } from "payload";

import type { JOBS_COLLECTION } from "../config.js";

export type JobsStore = {
  update(args: {
    collection: typeof JOBS_COLLECTION;
    depth: 0;
    where: Where;
    data: Record<string, unknown>;
  }): Promise<{ docs: Record<string, unknown>[]; errors: unknown[] }>;
  find(args: {
    collection: typeof JOBS_COLLECTION;
    depth: 0;
    pagination: false;
    where: Where;
  }): Promise<{ docs: unknown[] }>;
};
