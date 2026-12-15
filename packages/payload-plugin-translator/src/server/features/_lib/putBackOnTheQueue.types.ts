import type { PayloadRequest } from "payload";

import type { RunRecordStoreFactory } from "../../modules/runs/index";
import type { TaskRunner } from "../../modules/task-runner/index";
import type { AuthorisedHandle } from "../../shared/access/authorised";

export type PutBack = {
  req: PayloadRequest;
  runner: { retry: NonNullable<TaskRunner["retry"]> };
  runRecordStoreFactory: RunRecordStoreFactory;
  handles: AuthorisedHandle[];
};
