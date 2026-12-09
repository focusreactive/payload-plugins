"use client";

import type { DocumentId } from "../../../../types/wire/primitives.js";
import type { LiveKind } from "../../../entities/translation/index.js";
import { documentRows } from "../model/documentRows.js";
import { DocumentsSection } from "./DocumentsSection.js";
import { SelectionNotices } from "./SelectionNotices.js";
import type { useAddAll } from "./useAddAll.js";
import type { usePanelSelection } from "./usePanelSelection.js";

type SelectedDocumentsProps = {
  selection: ReturnType<typeof usePanelSelection>;
  live: ReadonlyMap<DocumentId, LiveKind>;
  addAll: ReturnType<typeof useAddAll>;
};

export function SelectedDocuments({ selection, live, addAll }: SelectedDocumentsProps) {
  if (!selection.settled) return null;
  const rows = documentRows({
    entries: selection.entries,
    names: selection.names,
    pageIds: selection.pageIds,
    live,
    unavailable: selection.unavailable,
  });
  return (
    <DocumentsSection
      rows={rows}
      addAll={addAll}
      notices={
        <SelectionNotices
          survivesReload={selection.survivesReload}
          writeRefused={selection.writes.latestWriteRefusal !== null}
          freezeLine={addAll.line}
          unreadableCount={selection.read.failedIdCount}
          onRetry={selection.read.retry}
        />
      }
      onRemove={(id) => selection.writes.remove([id])}
      onClear={selection.writes.clear}
    />
  );
}
