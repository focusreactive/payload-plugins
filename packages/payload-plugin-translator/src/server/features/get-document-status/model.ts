import type { CollectionSlug } from "payload";

import { addressOfStoredKey } from "../../../core/domain/document-address/index.js";
import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";
import type { TaskStatus } from "../../modules/task-runner/index.js";
import { lastTouched } from "../../modules/runs/index.js";
import type { ReportedRun } from "../../modules/runs/index.js";

/** What one status item is about: the document and the pair of locales. */
type DocumentStatusItemInput = (
  | {
      collection: {
        relationTo: CollectionSlug;
        value: string;
      };
    }
  | { global: string }
) & {
  source_lng: string;
  target_lng: string;
};

/** One target locale of one run, snake_case because the admin reads it off the wire. */
type DocumentStatusItem = {
  status: TaskStatus;
  created_at: string;
  updated_at: string;
  completed_at?: string;
  input: DocumentStatusItemInput;
  error?: { message: string };
  cancelled: boolean;
};

/**
 * Handler configuration
 */
export type GetDocumentStatusConfig = {
  managed: ManagedDocuments;
};

const documentOf = (row: ReportedRun["row"]) => {
  const address = addressOfStoredKey(row.collectionSlug, row.collectionId);
  if (address.kind === "global") return { global: address.global };
  return { collection: { relationTo: address.collection as CollectionSlug, value: address.id } };
};

/**
 * `error` is passed through rather than sanitised: the text is cleaned before it is stored, and a
 * second pass would collapse a named reason's own copy to the generic line.
 */
export function runToStatusItem({ row, status }: ReportedRun): DocumentStatusItem {
  return {
    status,
    created_at: row.queuedAt,
    updated_at: lastTouched(row),
    completed_at: row.outcome === "delivered" ? (row.settledAt ?? undefined) : undefined,
    input: {
      ...documentOf(row),
      source_lng: row.sourceLng,
      target_lng: row.targetLng,
    },
    error: row.error === null ? undefined : { message: row.error },
    cancelled: false,
  };
}
