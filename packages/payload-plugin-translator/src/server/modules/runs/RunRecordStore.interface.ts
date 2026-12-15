import type { CollectionSlug, Payload } from "payload";

import type { ID, RunHandle } from "../task-runner/types.js";
import type { RequestScope } from "../../shared/payload/RequestScope.shapes.js";
import type { RunRows } from "./RunRecordReads.types.js";
import type {
  RunDocument,
  RunIdentity,
  RunRecord,
  RunRecordKey,
  RunSettlement,
  RunStart,
} from "./RunRecord.types.js";

export type RunRecordStoreFactory = (payload: Payload, scope?: RequestScope) => RunRecordStore;

export interface RunRecordStore {
  /**
   * Record that this locale is queued. A key already recorded keeps its row — unless that row is
   * about a different document, which means the handle was reused and the old row is overwritten.
   */
  recordQueued(identity: RunIdentity): Promise<void>;
  /**
   * A row that is not there is not created. A row that had already ended is opened again, because
   * a run can be told to go a second time: a retry keeps the handle of the attempt it repeats, so
   * without this its outcome would still read as the one the retry was started to replace.
   */
  recordStarted(key: RunRecordKey, start: RunStart): Promise<void>;
  /**
   * Close the row. A row that is not there is not created, and an ending offered to a row that has
   * already ended is refused — a cancelled locale whose work then breaks the queue's own write
   * records the cancellation, not the wreckage.
   */
  recordSettled(key: RunRecordKey, settlement: RunSettlement): Promise<void>;
  find(key: RunRecordKey): Promise<RunRecord | null>;
  findByDocument(document: RunDocument): Promise<RunRecord[]>;
  findByHandles(handles: readonly RunHandle[]): Promise<RunRecord[]>;
  findLiveByDocument(document: RunDocument): Promise<RunRecord[]>;
  /**
   * Live means queued or running: `settledAt` is empty.
   */
  findLiveInCollection(collectionSlug: CollectionSlug): Promise<RunRecord[]>;
  findLiveForDocuments(collectionSlug: CollectionSlug, ids: readonly ID[]): Promise<RunRecord[]>;
  /**
   * Undelivered means settled without delivering: failed, plus the siblings the run never got to.
   */
  findRecentlyUndeliveredInCollection(
    collectionSlug: CollectionSlug,
    since: Date
  ): Promise<RunRecord[]>;
  /**
   * As above, plus the live rows, for the named documents only.
   */
  findLiveOrUndeliveredSince(
    collectionSlug: CollectionSlug,
    ids: readonly ID[],
    since: Date
  ): Promise<RunRecord[]>;
  findDeliveredSince(
    collectionSlug: CollectionSlug,
    ids: readonly ID[],
    since: Date
  ): Promise<RunRecord[]>;
  findByDocuments(collectionSlug: CollectionSlug, ids: readonly ID[]): Promise<RunRows>;
  /**
   * Resets only rows whose outcome is failed or abandoned; any other row, a started one included, is
   * left as it is, so a late call cannot undo a run the queue has since started.
   */
  recordRequeued(handles: readonly RunHandle[]): Promise<void>;
  deleteByDocument(document: RunDocument): Promise<void>;
  /**
   * Sets `publishOnTranslation` to false on the document's unsettled runs and returns how many
   * changed. Writes that column alone, so it cannot revert a progress write committed at the same
   * moment.
   */
  withdrawPublish(document: RunDocument): Promise<number>;
}
