"use client";

import { useId, useRef } from "react";

import { useCollapsedRows } from "../hooks/useCollapsedRows";
import { useConfinedToEditor } from "../hooks/useConfinedToEditor";
import { useCrumbLevels } from "../hooks/useCrumbLevels";
import { useLabelClicksInPanels } from "../hooks/useLabelClicksInPanels";
import { useOpenFieldFromPreview } from "../hooks/useOpenFieldFromPreview";
import { useOwnFormMarker } from "../hooks/useOwnFormMarker";
import { usePanelStack } from "../hooks/usePanelStack";
import { useRowChainResolver } from "../hooks/useRowChainResolver";
import { useRowHeaderClicks } from "../hooks/useRowHeaderClicks";
import { useTranslate } from "../hooks/useTranslate";
import { STYLE_HREF } from "../lib/constants";
import type { DefaultMode } from "../lib/headerClick";
import { STACKED_EDITING_CSS } from "../styles/index";
import { Panel } from "./Panel";
import { PanelStackContext, type PanelStackContextValue } from "./PanelStackContext";

export const StackedEditing = ({ defaultMode = "panel" }: { defaultMode?: DefaultMode }) => {
  const ownerId = useId().replaceAll(/[^a-zA-Z0-9]/gu, "");
  const markerRef = useRef<HTMLSpanElement>(null);
  const translate = useTranslate();

  const collapsedRows = useCollapsedRows(defaultMode === "panel");
  const panels = usePanelStack({
    resolve: useRowChainResolver(),
    onRowOpened: collapsedRows.forgetEditorExpansion,
  });

  useOwnFormMarker(markerRef, ownerId, defaultMode);
  useRowHeaderClicks({
    ownerId,
    mode: defaultMode,
    openRow: panels.openRow,
    onInlineToggle: collapsedRows.rememberEditorToggle,
  });
  useLabelClicksInPanels(ownerId);
  useOpenFieldFromPreview({ ownerId, openRow: panels.openRow, closeAll: panels.closeAll });

  const { crumbLevels, documentTitle } = useCrumbLevels(panels.levels, translate);
  const confined = useConfinedToEditor({ active: panels.levels.length > 0, markerRef });

  const panelStack: PanelStackContextValue = {
    confined,
    crumbLevels,
    documentTitle,
    keepPanels: panels.keepPanels,
    levels: panels.levels,
    mode: defaultMode,
    ownerId,
    translate,
  };

  return (
    <>
      <span hidden ref={markerRef} />
      <style href={STYLE_HREF} precedence="default">
        {STACKED_EDITING_CSS}
      </style>
      {panels.levels.length > 0 ? (
        <PanelStackContext value={panelStack}>
          <Panel depth={0} />
        </PanelStackContext>
      ) : null}
    </>
  );
};
