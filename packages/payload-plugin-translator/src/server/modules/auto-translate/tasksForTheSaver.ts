import type { PayloadRequest } from "payload";

import { storedKeyOf, type DocumentAddress } from "../../../core/domain/document-address/index.js";
import { authCollectionsOf, identityOf } from "../../shared/payload/identityOf.js";
import type { RunRecordStore } from "../runs/index.js";
import type { TaskInput } from "../task-runner/types.js";

import { askAtSave } from "./askAtSave.js";
import type { AutoTranslateRuntime, SaverVerdict } from "./EnqueueAfterSave.types.js";

/**
 * A save without a granted publish also withdraws the publish of the document's live runs: their
 * publish would otherwise release this saver's draft.
 */
export async function tasksForTheSaver(
  runtime: AutoTranslateRuntime,
  save: {
    req: PayloadRequest;
    address: DocumentAddress;
    tasks: TaskInput[];
    runs: RunRecordStore;
  }
): Promise<SaverVerdict> {
  const { req, address, tasks, runs } = save;
  const withdrawPublish = () => runs.withdrawPublish(storedKeyOf(address));
  const skip = async (because: string): Promise<SaverVerdict> => {
    return { kind: "skip", because, withdrawnPublishes: await withdrawPublish() };
  };

  const identity = identityOf(req, authCollectionsOf(req.payload));
  if (identity.kind === "nobody") {
    return skip("the save carries no user, so no right can be asked");
  }
  if (identity.kind === "unnameable") {
    return skip(
      "the save carries an actor this project cannot name: a user with no `id`, or with no `collection` where the project has more than one auth collection"
    );
  }

  const { requester } = identity;
  if (!(await askAtSave(runtime, req, requester, "translate"))) {
    return skip("the saver does not pass the `translate` gate");
  }
  if (await askAtSave(runtime, req, requester, "publish")) {
    return { kind: "queue", requester, tasks, withdrawnPublishes: 0 };
  }
  return {
    kind: "queue",
    requester,
    tasks: tasks.map((task) => ({ ...task, publishOnTranslation: false })),
    withdrawnPublishes: await withdrawPublish(),
  };
}
