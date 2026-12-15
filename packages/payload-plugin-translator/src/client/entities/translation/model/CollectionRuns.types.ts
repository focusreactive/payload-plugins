import type { DocumentId } from "../../../../types/wire/primitives";

type DocumentCount = number;

export type CollectionRuns = {
  queued: DocumentCount;
  translating: DocumentCount;
  liveIds: ReadonlySet<DocumentId>;
  failed: DocumentCount;
};
