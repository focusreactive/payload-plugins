"use client";

import { useConfig } from "@payloadcms/ui";

import type { DocumentId, LocaleCode } from "../../../../types/wire/primitives";
import type { SelectionEntry } from "../../../entities/bulk-selection/index";
import { useDocumentTitles } from "../../../entities/collection-documents/index";

type TitleRequest = {
  collection: string;
  entries: readonly SelectionEntry[];
  defaultLocale: LocaleCode | undefined;
};

export function useDisplayTitles({
  collection,
  entries,
  defaultLocale,
}: TitleRequest): ReadonlyMap<DocumentId, string> {
  const { getEntityConfig } = useConfig();
  const { useAsTitle } = getEntityConfig({ collectionSlug: collection }).admin;
  const untitled = entries.filter(({ title }) => title === null).map(({ id }) => id);
  const inDefaultLocale = useDocumentTitles({
    collection,
    ids: untitled,
    locale: defaultLocale ?? "",
    titleField: defaultLocale === undefined ? undefined : useAsTitle,
  });
  return new Map(
    entries.map(({ id, title }) => [id, title ?? inDefaultLocale.get(id) ?? `Untitled · ${id}`])
  );
}
