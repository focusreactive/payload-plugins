import type { DocKind, VeDocument } from "../shared/protocol.js";
import type { PageDocument } from "./documents/owners.js";

import {
  DATA_VE_ROW_ATTR,
  DATA_VE_ROW_COLLECTION_ATTR,
  DATA_VE_ROW_DOC_ID_ATTR,
  DATA_VE_ROW_HIDDEN_ATTR,
  DATA_VE_ROW_KEY_ATTR,
  DATA_VE_ROW_KIND_ATTR,
  DATA_VE_ROW_LOCALE_ATTR,
  DATA_VE_ROW_PATH_ATTR,
  DATA_VE_ROWS_ATTR,
  DATA_VE_ROWS_COLLECTION_ATTR,
  DATA_VE_ROWS_DOC_ID_ATTR,
  DATA_VE_ROWS_KEY_ATTR,
  DATA_VE_ROWS_KIND_ATTR,
  DATA_VE_ROWS_LOCALE_ATTR,
} from "../shared/protocol.js";
import { veDocumentOfPage } from "./documents/owners.js";

export type VisualEditingRowOptions = { locale?: string; hidden?: boolean; key?: string };

export type VisualEditingRowAttrs = Record<string, string>;

export type MarkedRow = VeDocument & {
  path: string;
  rowId: string;
  key?: string;
  readInLocale?: string;
};

const DOC_KINDS: readonly string[] = ["collection", "global"] satisfies DocKind[];

export const visualEditingRow = (
  owner: PageDocument,
  path: string,
  rowId: string | number,
  { hidden = false, key, locale }: VisualEditingRowOptions = {}
): VisualEditingRowAttrs => {
  const { collectionSlug, docId, kind } = veDocumentOfPage(owner);
  return {
    [DATA_VE_ROW_ATTR]: String(rowId),
    [DATA_VE_ROW_COLLECTION_ATTR]: collectionSlug,
    [DATA_VE_ROW_KIND_ATTR]: kind,
    [DATA_VE_ROW_PATH_ATTR]: path,
    ...(docId !== undefined && { [DATA_VE_ROW_DOC_ID_ATTR]: docId }),
    ...(locale !== undefined && { [DATA_VE_ROW_LOCALE_ATTR]: locale }),
    ...(hidden && { [DATA_VE_ROW_HIDDEN_ATTR]: "" }),
    ...(key !== undefined && { [DATA_VE_ROW_KEY_ATTR]: key }),
  };
};

export const applyVisualEditingRow = (
  element: HTMLElement,
  owner: PageDocument,
  path: string,
  rowId: string | number,
  options?: VisualEditingRowOptions
): void => {
  if (!options?.hidden) element.removeAttribute(DATA_VE_ROW_HIDDEN_ATTR);
  if (options?.key === undefined) element.removeAttribute(DATA_VE_ROW_KEY_ATTR);
  for (const [name, value] of Object.entries(visualEditingRow(owner, path, rowId, options))) {
    element.setAttribute(name, value);
  }
};

export const readMarkedRow = (element: Element): MarkedRow | null => {
  const rowId = element.getAttribute(DATA_VE_ROW_ATTR);
  const path = element.getAttribute(DATA_VE_ROW_PATH_ATTR);
  const collectionSlug = element.getAttribute(DATA_VE_ROW_COLLECTION_ATTR);
  const kind = element.getAttribute(DATA_VE_ROW_KIND_ATTR);
  if (!rowId || !path || !collectionSlug || !DOC_KINDS.includes(kind ?? "")) return null;
  const docId = element.getAttribute(DATA_VE_ROW_DOC_ID_ATTR);
  const readInLocale = element.getAttribute(DATA_VE_ROW_LOCALE_ATTR);
  const key = element.getAttribute(DATA_VE_ROW_KEY_ATTR);
  return {
    collectionSlug,
    kind: kind as DocKind,
    path,
    rowId,
    ...(key !== null && { key }),
    ...(docId !== null && { docId }),
    ...(readInLocale !== null && { readInLocale }),
  };
};

export type VisualEditingRowsOptions = { key?: string; locale?: string };

export type MarkedRows = VeDocument & { path: string; key?: string; readInLocale?: string };

export const visualEditingRows = (
  owner: PageDocument,
  path: string,
  { key, locale }: VisualEditingRowsOptions = {}
): VisualEditingRowAttrs => {
  const { collectionSlug, docId, kind } = veDocumentOfPage(owner);
  return {
    [DATA_VE_ROWS_ATTR]: path,
    [DATA_VE_ROWS_COLLECTION_ATTR]: collectionSlug,
    [DATA_VE_ROWS_KIND_ATTR]: kind,
    ...(docId !== undefined && { [DATA_VE_ROWS_DOC_ID_ATTR]: docId }),
    ...(key !== undefined && { [DATA_VE_ROWS_KEY_ATTR]: key }),
    ...(locale !== undefined && { [DATA_VE_ROWS_LOCALE_ATTR]: locale }),
  };
};

export const applyVisualEditingRows = (
  element: HTMLElement,
  owner: PageDocument,
  path: string,
  options?: VisualEditingRowsOptions
): void => {
  for (const [name, value] of Object.entries(visualEditingRows(owner, path, options))) {
    element.setAttribute(name, value);
  }
};

export const readMarkedRows = (element: Element): MarkedRows | null => {
  const path = element.getAttribute(DATA_VE_ROWS_ATTR);
  const collectionSlug = element.getAttribute(DATA_VE_ROWS_COLLECTION_ATTR);
  const kind = element.getAttribute(DATA_VE_ROWS_KIND_ATTR);
  if (!path || !collectionSlug || !DOC_KINDS.includes(kind ?? "")) return null;
  const docId = element.getAttribute(DATA_VE_ROWS_DOC_ID_ATTR);
  const key = element.getAttribute(DATA_VE_ROWS_KEY_ATTR);
  const readInLocale = element.getAttribute(DATA_VE_ROWS_LOCALE_ATTR);
  return {
    collectionSlug,
    kind: kind as DocKind,
    path,
    ...(docId !== null && { docId }),
    ...(key !== null && { key }),
    ...(readInLocale !== null && { readInLocale }),
  };
};
