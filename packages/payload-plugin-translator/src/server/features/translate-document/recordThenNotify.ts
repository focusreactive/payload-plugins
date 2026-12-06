import { TranslatorBug } from "../../../core/errors/index.js";
import {
  LifecycleNotifier,
  type TranslationLifecycleCallbacks,
  type TranslationTask,
} from "../../modules/lifecycle/index.js";
import {
  storedFilters,
  storedLists,
  type RunRecord,
  type RunRecordStoreFactory,
} from "../../modules/runs/index.js";
import type { RunOutcome } from "../../modules/runs/RunRecord.types.js";
import type { TaskRunnerContext } from "../../modules/task-runner/index.js";
import { toClientErrorMessage } from "../../shared/http/index.js";
import type { RequestScope } from "../../shared/payload/RequestScope.shapes.js";

import { now, writeOrLog } from "./runRecordWrites.js";

const requesterIdOf = (scope: RequestScope): string | null => {
  return scope.requester == null ? null : String(scope.requester.userId);
};

function messageOf(error: unknown): string | undefined {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return undefined;
}

const documentOf = (work: { collectionSlug: string; collectionId: string; sourceLng: string }) => {
  return {
    collection: work.collectionSlug,
    id: work.collectionId,
    sourceLng: work.sourceLng,
  };
};

const taskFromRow = (row: RunRecord): TranslationTask => {
  return {
    collection: row.collectionSlug,
    id: row.collectionId,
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
      await runs.recordQueued({
        handle: run.handle,
        targetLng: run.targetLng,
        collectionSlug: event.work.collectionSlug,
        collectionId: event.work.collectionId,
        sourceLng: event.work.sourceLng,
        filters: storedFilters(event.work.filters),
        lists: storedLists(event.work.lists),
        publishOnTranslation: event.work.publishOnTranslation,
        requesterId: requesterIdOf(asked),
        requesterCollection: asked.requester?.userCollection ?? null,
        queuedAt: now(),
      });
      return await notifier.queued({ ...run, ...documentOf(event.work) });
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
