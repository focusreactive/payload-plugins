import type { PageDocument } from "@focus-reactive/payload-plugin-visual-editing/client";

import { visualEditingRow } from "@focus-reactive/payload-plugin-visual-editing/client";

export type EditedRows = { document: PageDocument; path: string; key?: string };

export type EditedField = { document: PageDocument; path: string; key?: string };

export type RowAttrs = Record<string, string>;

export type WithEditedRows<Block> = Block & { editedRows?: EditedRows };

export const rowAttrsAt = (
  document: PageDocument | undefined,
  path: string,
  rowId: string | null | undefined,
  key?: string
): RowAttrs | undefined =>
  document && rowId
    ? visualEditingRow(document, path, rowId, key === undefined ? {} : { key })
    : undefined;

export const rowAttrsOf = (
  editedRows: EditedRows | undefined,
  field: string,
  rowId: string | null | undefined
): RowAttrs | undefined =>
  rowAttrsAt(
    editedRows?.document,
    `${editedRows?.path}.${field}`,
    rowId,
    editedRows?.key === undefined ? undefined : `${editedRows.key}.${field}`
  );

export const fieldOfRow = (
  editedRows: EditedRows | undefined,
  path: string,
  key: string
): EditedField | undefined =>
  editedRows && {
    document: editedRows.document,
    path: `${editedRows.path}.${path}`,
    ...(editedRows.key !== undefined && { key: `${editedRows.key}.${key}` }),
  };
