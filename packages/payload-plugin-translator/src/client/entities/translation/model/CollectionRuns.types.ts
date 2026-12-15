import type { DocumentId } from "../../../../types/wire/primitives.js";

type DocumentCount = number;

export type CollectionRuns = {
  queued: DocumentCount;
  translating: DocumentCount;
  liveIds: ReadonlySet<DocumentId>;
  failed: DocumentCount;
};
