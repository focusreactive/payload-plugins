"use client";

import { useListQuery, useLocale, useSelection } from "@payloadcms/ui";
import { useLayoutEffect, useRef } from "react";

import { useBulkSelectionWrites } from "../../../entities/bulk-selection/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { useListView } from "../../../shared/lib/payload/hooks/useListView.js";
import { freezeEdge } from "../model/freezeEdge.js";
import { tickChanges } from "../model/tickChanges.js";
import type { SelectAllMode, TickBaseline } from "../model/tickChanges.types.js";
import type { FreezeView } from "./useFreezeView.js";

type FollowRequest = {
  collection: string;
  enabled: boolean;
  freeze: FreezeView;
};

export function useFollowEditorTicks({ collection, enabled, freeze }: FollowRequest) {
  const { query } = useListQuery();
  const { selectedIDs, selectAll, totalDocs } = useSelection();
  const { code: locale } = useLocale();
  const { maxDocumentsPerRequest } = useTranslateKitConfig();
  const view = useListView();
  const { add, remove } = useBulkSelectionWrites(collection);
  const baseline = useRef<TickBaseline | null>(null);
  const latest = useRef({ view, locale, freeze, add, remove });

  useLayoutEffect(() => {
    latest.current = { view, locale, freeze, add, remove };
  });

  useLayoutEffect(() => {
    if (!enabled) {
      baseline.current = null;
      return;
    }
    const mode: SelectAllMode = selectAll ?? "none";
    const now = { query, ticked: new Set(selectedIDs.map(String)), selectAll: mode };
    const before = baseline.current;
    if (before === null) {
      baseline.current = { ...now, payloadClearOwed: false };
      return;
    }
    const change = tickChanges(before, now);
    baseline.current = change.next;
    const current = latest.current;

    if (change.added.length > 0) {
      const titles = new Map(current.view.rows.map(({ id, title }) => [id, title]));
      current.add(change.added.map((id) => ({ id, title: titles.get(id) ?? null })));
    }
    if (change.removed.length > 0) current.remove(change.removed);

    const edge = freezeEdge({
      before: before.selectAll,
      after: mode,
      change: change.kind,
      totalDocs,
      limit: maxDocumentsPerRequest,
    });
    if (edge === "start" && typeof totalDocs === "number") {
      current.freeze.start({
        view: { ...current.view.query, locale: current.locale },
        totalDocs,
        pageCount: now.ticked.size,
        withdrawableBy: query,
      });
    }
    if (edge === "withdraw") current.freeze.withdraw(query);
  }, [enabled, query, selectedIDs, selectAll, totalDocs, maxDocumentsPerRequest]);
}
