import {
  addressOfStoredKey,
  type DocumentAddress,
} from "../../../core/domain/document-address/index";

import type { RunRecord } from "./RunRecord.types";

export function addressOfRun(
  row: Pick<RunRecord, "collectionSlug" | "collectionId">
): DocumentAddress {
  return addressOfStoredKey(row.collectionSlug, row.collectionId);
}
