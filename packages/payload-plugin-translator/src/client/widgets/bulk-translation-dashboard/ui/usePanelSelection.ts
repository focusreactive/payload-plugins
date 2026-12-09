"use client";

import type { DocumentId, LocaleCode } from "../../../../types/wire/primitives.js";
import {
  useBulkSelection,
  useBulkSelectionContext,
  useBulkSelectionWrites,
} from "../../../entities/bulk-selection/index.js";
import { useSelectionListState } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { useListView } from "../../../shared/lib/payload/hooks/useListView.js";
import { useDisplayTitles } from "./useDisplayTitles.js";

export function usePanelSelection(collection: string, defaultLocale: LocaleCode | undefined) {
  const { maxDocumentsPerRequest } = useTranslateKitConfig();
  const { repository } = useBulkSelectionContext();
  const stored = useBulkSelection(collection);
  const writes = useBulkSelectionWrites(collection);
  const view = useListView();
  const entries = stored.data ?? [];
  const ids = entries.map(({ id }) => id);
  const asksCounts = ids.length <= maxDocumentsPerRequest;
  const read = useSelectionListState(collection, ids, asksCounts);
  const known = new Set(read.state?.docs.map(({ id }) => id));
  const unavailable = new Set<DocumentId>(
    ids.filter((id) => read.answeredIds.has(id) && !known.has(id))
  );

  return {
    settled: stored.data !== undefined,
    entries,
    ids,
    survivesReload: repository.survivesReload,
    writes,
    read,
    asksCounts,
    unavailable,
    names: useDisplayTitles({ collection, entries, defaultLocale }),
    pageIds: new Set(view.rows.map(({ id }) => id)),
  };
}
