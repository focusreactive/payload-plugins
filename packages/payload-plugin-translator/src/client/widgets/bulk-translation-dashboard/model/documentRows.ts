import type { DocumentId } from "../../../../types/wire/primitives";
import type { SelectionEntry } from "../../../entities/bulk-selection/index";
import type { LiveKind } from "../../../entities/translation/index";
import type { DocumentRowData, DocumentRowNote } from "./DocumentRows.types";

type RowSources = {
  entries: readonly SelectionEntry[];
  names: ReadonlyMap<DocumentId, string>;
  pageIds: ReadonlySet<DocumentId>;
  live: ReadonlyMap<DocumentId, LiveKind>;
  failed: ReadonlyMap<DocumentId, readonly string[]>;
  queuedByPanel: ReadonlySet<DocumentId>;
  unavailable: ReadonlySet<DocumentId>;
};

function noteOf(
  id: DocumentId,
  { live, failed, queuedByPanel, unavailable }: RowSources
): DocumentRowNote | null {
  if (unavailable.has(id)) return "unavailable";
  const state = live.get(id);
  if (state !== undefined) return { state, queuedByPanel: queuedByPanel.has(id) };
  const lines = failed.get(id);
  return lines === undefined ? null : { state: "failed", lines };
}

export function documentRows(sources: RowSources): DocumentRowData[] {
  return sources.entries.map(({ id }) => ({
    id,
    name: sources.names.get(id) ?? `Untitled · ${id}`,
    onThisPage: sources.pageIds.has(id),
    note: noteOf(id, sources),
  }));
}
