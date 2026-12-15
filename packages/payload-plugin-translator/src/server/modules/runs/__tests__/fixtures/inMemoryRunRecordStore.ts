import type { CollectionSlug } from "payload";

import type { RunRecordStore } from "../../RunRecordStore.interface.js";
import type { RunRecord } from "../../RunRecord.types.js";
import { isRetryable } from "../../retryableOutcomes.js";
import { clearedByRequeue } from "../../progressColumns.js";

const matches = (row: RunRecord, slug: string, id: string): boolean => {
  return row.collectionSlug === slug && row.collectionId === id;
};

const isLive = (row: RunRecord) => row.settledAt === null;
const keyOf = (row: RunRecord) => `${row.handle}\u0000${row.targetLng}`;

export type InMemoryOptions = {
  readCeiling?: number;
  log?: string[];
};

type Calls = {
  findRecentlyUndeliveredInCollection: number;
  findByDocuments: number;
  recordRequeued: number;
};

const newestFirst = (a: RunRecord, b: RunRecord) => b.queuedAt.localeCompare(a.queuedAt);

export const inMemoryRunRecordStore = (
  options: InMemoryOptions = {}
): RunRecordStore & { rows: RunRecord[]; calls: Calls } => {
  const { readCeiling = 500, log } = options;
  const rows: RunRecord[] = [];
  const calls: Calls = {
    findRecentlyUndeliveredInCollection: 0,
    findByDocuments: 0,
    recordRequeued: 0,
  };
  const inCollection = (slug: string, ids: readonly string[]) => {
    return rows.filter((row) => row.collectionSlug === slug && ids.includes(row.collectionId));
  };

  return {
    rows,
    calls,
    async findByDocuments(slug, ids) {
      calls.findByDocuments += 1;
      const found = inCollection(slug, ids).sort(newestFirst);
      return { rows: found.slice(0, readCeiling), truncated: found.length > readCeiling };
    },
    async recordRequeued(handles) {
      calls.recordRequeued += 1;
      log?.push("recordRequeued");
      for (const row of rows) {
        if (handles.includes(row.handle) && isRetryable(row.outcome)) {
          Object.assign(row, clearedByRequeue);
        }
      }
    },
    async recordQueued({ document, ...details }) {
      const row: RunRecord = {
        ...details,
        collectionSlug: document.slug as CollectionSlug,
        collectionId: document.id,
        startedAt: null,
        settledAt: null,
        outcome: null,
        error: null,
        attempts: null,
      };
      if (!rows.some((one) => keyOf(one) === keyOf(row))) rows.push(row);
    },
    async recordStarted(key, start) {
      const row = rows.find((one) => keyOf(one) === `${key.handle}\u0000${key.targetLng}`);
      if (row) Object.assign(row, start, { settledAt: null, outcome: null, error: null });
    },
    async recordSettled(key, settlement) {
      const row = rows.find((one) => keyOf(one) === `${key.handle}\u0000${key.targetLng}`);
      if (row) Object.assign(row, settlement);
    },
    async find(key) {
      return rows.find((one) => keyOf(one) === `${key.handle}\u0000${key.targetLng}`) ?? null;
    },
    async findByDocument(document) {
      return rows.filter((row) => matches(row, document.slug, document.id));
    },
    async findByHandles(handles) {
      return rows.filter((row) => handles.includes(row.handle));
    },
    async findLiveByDocument(document) {
      return rows.filter((row) => matches(row, document.slug, document.id) && isLive(row));
    },
    async findLiveInCollection(slug) {
      return rows.filter((row) => row.collectionSlug === slug && isLive(row));
    },
    async findLiveForDocuments(slug, ids) {
      return inCollection(slug, ids).filter(isLive);
    },
    async findRecentlyUndeliveredInCollection(slug, since) {
      calls.findRecentlyUndeliveredInCollection += 1;
      return rows.filter((row) => {
        return (
          row.collectionSlug === slug &&
          isRetryable(row.outcome) &&
          row.settledAt !== null &&
          new Date(row.settledAt) > since
        );
      });
    },
    async findLiveOrUndeliveredSince(slug, ids, since) {
      return inCollection(slug, ids).filter((row) => {
        if (isLive(row)) return true;
        const undelivered = row.outcome === "failed" || row.outcome === "abandoned";
        return undelivered && new Date(row.settledAt ?? 0) > since;
      });
    },
    async findDeliveredSince(slug, ids, since) {
      return inCollection(slug, ids).filter((row) => {
        return row.outcome === "delivered" && new Date(row.settledAt ?? 0) > since;
      });
    },
    async withdrawPublish(document) {
      const lowered = rows.filter((row) => {
        return matches(row, document.slug, document.id) && isLive(row) && row.publishOnTranslation;
      });
      for (const row of lowered) row.publishOnTranslation = false;
      return lowered.length;
    },
    async deleteByDocument(document) {
      for (let at = rows.length - 1; at >= 0; at--) {
        const row = rows[at];
        if (row && matches(row, document.slug, document.id)) rows.splice(at, 1);
      }
    },
  };
};
