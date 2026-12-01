import type { PageDocument } from "@focus-reactive/payload-plugin-visual-editing/client";

import { visualEditingRow } from "@focus-reactive/payload-plugin-visual-editing/client";

export type EditedRows = { document: PageDocument; path: string };

export type RowAttrs = Record<string, string>;

export type WithEditedRows<Block> = Block & { editedRows?: EditedRows };

export const rowAttrsAt = (
  document: PageDocument | undefined,
  path: string,
  rowId: string | null | undefined
): RowAttrs | undefined =>
  document && rowId ? visualEditingRow(document, path, rowId) : undefined;

export const rowAttrsOf = (
  editedRows: EditedRows | undefined,
  field: string,
  rowId: string | null | undefined
): RowAttrs | undefined => rowAttrsAt(editedRows?.document, `${editedRows?.path}.${field}`, rowId);
