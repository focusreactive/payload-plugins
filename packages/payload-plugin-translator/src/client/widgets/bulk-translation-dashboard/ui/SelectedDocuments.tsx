"use client";

import type { DocumentId } from "../../../../types/wire/primitives";
import type { LiveKind } from "../../../entities/translation/index";
import { documentRows } from "../model/documentRows";
import { DocumentsSection } from "./DocumentsSection";
import { SelectionNotices } from "./SelectionNotices";
import type { useAddAll } from "./useAddAll";
import type { usePanelSelection } from "./usePanelSelection";

type SelectedDocumentsProps = {
  selection: ReturnType<typeof usePanelSelection>;
  live: ReadonlyMap<DocumentId, LiveKind>;
  failed: ReadonlyMap<DocumentId, readonly string[]>;
  queuedByPanel: ReadonlySet<DocumentId>;
  addAll: ReturnType<typeof useAddAll>;
};

export function SelectedDocuments({
  selection,
  live,
  failed,
  queuedByPanel,
  addAll,
}: SelectedDocumentsProps) {
  if (!selection.settled) return null;
  const rows = documentRows({
    entries: selection.entries,
    names: selection.names,
    pageIds: selection.pageIds,
    live,
    failed,
    queuedByPanel,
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
