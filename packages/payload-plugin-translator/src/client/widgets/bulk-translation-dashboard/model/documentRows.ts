import type { DocumentId } from "../../../../types/wire/primitives.js";
import type { SelectionEntry } from "../../../entities/bulk-selection/index.js";
import type { LiveKind } from "../../../entities/translation/index.js";
import type { DocumentRowData, DocumentRowNote } from "./DocumentRows.types.js";

type RowSources = {
  entries: readonly SelectionEntry[];
  names: ReadonlyMap<DocumentId, string>;
  pageIds: ReadonlySet<DocumentId>;
  live: ReadonlyMap<DocumentId, LiveKind>;
  unavailable: ReadonlySet<DocumentId>;
};

function noteOf(id: DocumentId, { live, unavailable }: RowSources): DocumentRowNote | null {
  if (unavailable.has(id)) return "unavailable";
  return live.get(id) ?? null;
}

export function documentRows(sources: RowSources): DocumentRowData[] {
  return sources.entries.map(({ id }) => ({
    id,
    name: sources.names.get(id) ?? `Untitled · ${id}`,
    onThisPage: sources.pageIds.has(id),
    note: noteOf(id, sources),
  }));
}
