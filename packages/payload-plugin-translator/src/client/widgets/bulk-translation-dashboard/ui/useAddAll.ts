"use client";

import { useListQuery, useLocale, useSelection } from "@payloadcms/ui";

import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { useListView } from "../../../shared/lib/payload/hooks/useListView.js";
import { addAllReason } from "../model/addAllReason.js";
import { overLimitLine } from "../model/overLimitLine.js";
import type { FreezeView } from "./useFreezeView.js";

export function useAddAll(freeze: FreezeView) {
  const { selectedIDs, selectAll, totalDocs } = useSelection();
  const { isGroupingBy } = useListQuery();
  const { code: locale } = useLocale();
  const { maxDocumentsPerRequest } = useTranslateKitConfig();
  const { query } = useListView();
  const count = typeof totalDocs === "number" ? totalDocs : undefined;

  return {
    label: count === undefined ? "Add all the list shows" : `Add all ${count} the list shows`,
    reason: addAllReason({
      grouped: isGroupingBy,
      queuing: freeze.queuing,
      totalDocs: count,
      limit: maxDocumentsPerRequest,
    }),
    busy: freeze.pending,
    line:
      freeze.line ??
      overLimitLine({
        selectAll: selectAll ?? "none",
        totalDocs: count,
        limit: maxDocumentsPerRequest,
      }),
    onClick: () => {
      if (count === undefined) return;
      freeze.start({
        view: { ...query, locale },
        totalDocs: count,
        pageCount: selectedIDs.length,
        withdrawableBy: null,
      });
    },
  };
}
