import type { PageDocument } from "@focus-reactive/payload-plugin-visual-editing/client";

import { visualEditingRow } from "@focus-reactive/payload-plugin-visual-editing/client";

export type EditedRows = { document: PageDocument; path: string };

export type RowAttrs = Record<string, string>;

export type WithEditedRows<Block> = Block & { editedRows?: EditedRows };

export const rowAttrsOf = (
  editedRows: EditedRows | undefined,
  field: string,
  rowId: string | null | undefined
): RowAttrs | undefined =>
  editedRows && rowId
    ? visualEditingRow(editedRows.document, `${editedRows.path}.${field}`, rowId)
    : undefined;
