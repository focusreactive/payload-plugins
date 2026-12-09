import type { ViewDocumentsQuery } from "../../../../types/wire/ViewDocuments.js";

const untouchedByTranslationRefresh = ["payload"] as const;

export const matchingKey = (collection: string, query: ViewDocumentsQuery) =>
  [...untouchedByTranslationRefresh, "matching", collection, JSON.stringify(query)] as const;

export const titlesKey = (collection: string, locale: string, titleField: string, ids: string) =>
  [...untouchedByTranslationRefresh, "titles", collection, locale, titleField, ids] as const;
