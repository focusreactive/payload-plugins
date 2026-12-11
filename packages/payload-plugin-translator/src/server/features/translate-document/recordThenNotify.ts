import { TranslatorBug } from "../../../core/errors/index.js";
import { storedKeyOf } from "../../../core/domain/document-address/index.js";
import {
  LifecycleNotifier,
  type TranslationLifecycleCallbacks,
  type TranslationTask,
} from "../../modules/lifecycle/index.js";
import {
  addressOfRun,
  storedFilters,
  storedLists,
  type RunRecord,
  type RunRecordStoreFactory,
} from "../../modules/runs/index.js";
import type { RunOutcome } from "../../modules/runs/RunRecord.types.js";
import type { TaskRunnerContext } from "../../modules/task-runner/index.js";
import { toClientErrorMessage } from "../../shared/http/index.js";
import { askOf } from "../../shared/access/authorised.js";

import { now, writeOrLog } from "./runRecordWrites.js";

function messageOf(error: unknown): string | undefined {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return undefined;
}

const taskFromRow = (row: RunRecord): TranslationTask => {
  return {
    ...addressOfRun(row),
    sourceLng: row.sourceLng,
    targetLng: row.targetLng,
    handle: row.handle,
  };
};

export const recordThenNotify = (
  lifecycle: TranslationLifecycleCallbacks,
  storeFactory: RunRecordStoreFactory
): TaskRunnerContext["report"] => {
  return async (payload, run, event, scope) => {
    const asked = scope ?? {};
    const runs = storeFactory(payload, asked);
    const notifier = new LifecycleNotifier(lifecycle, payload.logger);

    if (event.state === "queued") {
      const { filters, lists, publishOnTranslation, requester } = askOf(event.work);
      await runs.recordQueued({
        handle: run.handle,
        targetLng: run.targetLng,
        document: storedKeyOf(event.work.document),
        sourceLng: event.work.sourceLng,
        filters: storedFilters(filters),
        lists: storedLists(lists),
        publishOnTranslation,
        requesterId: requester == null ? null : String(requester.userId),
        requesterCollection: requester?.userCollection ?? null,
        queuedAt: now(),
      });
      return await notifier.queued({
        ...run,
        ...event.work.document,
        sourceLng: event.work.sourceLng,
      });
    }

    const settle = (outcome: RunOutcome, error: string | null) => {
      return writeOrLog(payload, asked, () =>
        runs.recordSettled(run, { settledAt: now(), outcome, error })
      );
    };

    const row = await runs.find(run);
    if (row?.settledAt) return;

    const task = row === null ? null : taskFromRow(row);

    switch (event.state) {
      case "delivered":
        await settle("delivered", null);
        return await (task === null ? undefined : notifier.completed(task));
      case "failed":
        await settle("failed", toClientErrorMessage(messageOf(event.error)));
        return await (task === null ? undefined : notifier.failed(task, event.error));
      case "abandoned":
        await settle("abandoned", null);
        return await (task === null ? undefined : notifier.abandoned(task));
      case "cancelled":
        await settle("cancelled", null);
        return await (task === null ? undefined : notifier.cancelled(task));
      default: {
        const exhaustive: never = event;
        throw new TranslatorBug(`unhandled run ending: ${String(exhaustive)}`);
      }
    }
  };
};
