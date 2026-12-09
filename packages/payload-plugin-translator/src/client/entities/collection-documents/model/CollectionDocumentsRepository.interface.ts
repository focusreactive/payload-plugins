import type { CollectionSlug, DocumentId, LocaleCode } from "../../../../types/wire/primitives.js";
import type {
  TitleInLocale,
  ViewDocuments,
  ViewDocumentsQuery,
} from "../../../../types/wire/ViewDocuments.js";

export type MatchingRequest = {
  collection: CollectionSlug;
  query: ViewDocumentsQuery;
  signal?: AbortSignal;
};

export type TitlesRequest = {
  collection: CollectionSlug;
  ids: readonly DocumentId[];
  locale: LocaleCode;
  titleField: string;
};

/**
 * An id absent from the map is gone or not readable by the caller.
 */
export type TitlesById = ReadonlyMap<DocumentId, TitleInLocale>;

export interface CollectionDocumentsRepository {
  matching(request: MatchingRequest): Promise<ViewDocuments>;
  titles(request: TitlesRequest): Promise<TitlesById>;
}
