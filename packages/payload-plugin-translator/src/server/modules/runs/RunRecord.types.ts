import type { CollectionSlug } from "payload";

import type { StoredDocumentKey } from "../../../core/domain/document-address/index.js";
import type { ID, RunHandle, TaskEvent } from "../task-runner/types.js";

export type RunOutcome = Exclude<TaskEvent["state"], "queued">;

type RunDetails = {
  handle: RunHandle;
  sourceLng: string;
  targetLng: string;
  filters: string | null;
  lists: string | null;
  publishOnTranslation: boolean;
  requesterId: string | null;
  requesterCollection: string | null;
  queuedAt: string;
};

type RunProgress = {
  startedAt: string | null;
  settledAt: string | null;
  outcome: RunOutcome | null;
  error: string | null;
  attempts: number | null;
};

export type RunIdentity = RunDetails & { document: StoredDocumentKey };

export type RunRecord = RunDetails &
  RunProgress & {
    collectionSlug: CollectionSlug;
    collectionId: ID;
  };

export type RunRecordKey = Pick<RunRecord, "handle" | "targetLng">;

export type RunDocument = StoredDocumentKey;

export type RunStart = {
  startedAt: string;
  attempts: number;
};

/**
 * What became of one locale, and when the plugin was told — `TaskEvent` carries no timestamp of its
 * own, so `settledAt` is the telling, not the happening.
 */
export type RunSettlement = {
  settledAt: string;
  outcome: RunOutcome;
  error: string | null;
};
