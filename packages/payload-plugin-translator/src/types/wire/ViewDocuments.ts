import type { DocumentId, LocaleCode } from "./primitives.js";

export type ViewDocumentsQuery = {
  where?: Record<string, unknown>;
  search?: string;
  sort?: string;
  page?: number;
  limit?: number;
  locale: LocaleCode;
};

export const ID_AS_TITLE = "id";

/**
 * `null` when the title field is empty in the locale read.
 */
export type TitleInLocale = string | null;

export type ViewDocument = {
  id: DocumentId;
  title: TitleInLocale;
};

export type ViewDocuments = {
  total: number;
  docs: ViewDocument[] | null;
};
