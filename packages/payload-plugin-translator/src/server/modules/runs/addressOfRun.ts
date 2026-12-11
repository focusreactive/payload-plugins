import {
  addressOfStoredKey,
  type DocumentAddress,
} from "../../../core/domain/document-address/index.js";

import type { RunRecord } from "./RunRecord.types.js";

export function addressOfRun(
  row: Pick<RunRecord, "collectionSlug" | "collectionId">
): DocumentAddress {
  return addressOfStoredKey(row.collectionSlug, row.collectionId);
}
