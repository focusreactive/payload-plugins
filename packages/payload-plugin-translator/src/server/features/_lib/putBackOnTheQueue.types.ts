import type { PayloadRequest } from "payload";

import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import type { TaskRunner } from "../../modules/task-runner/index.js";
import type { AuthorisedHandle } from "../../shared/access/authorised.js";

export type PutBack = {
  req: PayloadRequest;
  runner: { retry: NonNullable<TaskRunner["retry"]> };
  runRecordStoreFactory: RunRecordStoreFactory;
  handles: AuthorisedHandle[];
};
