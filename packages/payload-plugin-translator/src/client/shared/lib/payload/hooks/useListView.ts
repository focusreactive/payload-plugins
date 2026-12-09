import { useConfig, useListQuery } from "@payloadcms/ui";
import { useMemo } from "react";

import type { ViewDocument, ViewDocumentsQuery } from "../../../../../types/wire/ViewDocuments.js";
import { idOf } from "../../../utils/idOf.js";
import { titleOf } from "../../../utils/titleOf.js";

export type ListRow = ViewDocument;

type ListView = {
  collection: string;
  rows: readonly ListRow[];
  query: Omit<ViewDocumentsQuery, "locale">;
};

/**
 * Skips the id-less `{}` Payload puts in `data.docs` per group when the list is grouped (`@payloadcms/next` 3.90 `handleGroupBy`).
 */
function rowsOf(
  docs: readonly Record<string, unknown>[],
  useAsTitle: string | undefined
): ListRow[] {
  return docs.flatMap((doc) => {
    const id = idOf(doc.id);
    return id === null ? [] : [{ id, title: titleOf(doc, useAsTitle) }];
  });
}

export function useListView(): ListView {
  const { collectionSlug, data, query } = useListQuery();
  const { getEntityConfig } = useConfig();
  const useAsTitle = getEntityConfig({ collectionSlug }).admin.useAsTitle;
  const { where, search, sort, page, limit } = query;
  const sortText = Array.isArray(sort) ? sort.join(",") : sort;

  return useMemo(() => {
    return {
      collection: collectionSlug,
      rows: rowsOf(data?.docs ?? [], useAsTitle),
      query: { where, search, sort: sortText, page, limit },
    };
  }, [collectionSlug, data, useAsTitle, where, search, sortText, page, limit]);
}
