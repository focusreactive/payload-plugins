import type { CollectionSlug } from "payload";

import type { RunOutcome, RunRecord } from "./RunRecord.types.js";
import type { RunRecordDoc } from "./toRecord.types.js";

const text = (value: unknown): string | null => {
  return value == null ? null : String(value);
};

const moment = (value: unknown): string | null => {
  return value == null ? null : new Date(value as string | number | Date).toISOString();
};

export function toRecord(doc: RunRecordDoc): RunRecord {
  return {
    handle: String(doc.handle),
    collectionSlug: String(doc.collectionSlug) as CollectionSlug,
    collectionId: String(doc.collectionId),
    sourceLng: String(doc.sourceLng),
    targetLng: String(doc.targetLng),
    filters: text(doc.filters),
    lists: text(doc.lists),
    publishOnTranslation: doc.publishOnTranslation === true,
    requesterId: text(doc.requesterId),
    requesterCollection: text(doc.requesterCollection),
    queuedAt: moment(doc.queuedAt) ?? new Date(0).toISOString(),
    startedAt: moment(doc.startedAt),
    settledAt: moment(doc.settledAt),
    outcome: text(doc.outcome) as RunOutcome | null,
    error: text(doc.error),
    attempts: doc.attempts == null ? null : Number(doc.attempts),
  };
}
