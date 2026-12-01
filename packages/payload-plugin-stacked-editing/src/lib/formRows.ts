import type { FormState } from "payload";

import type { RowLevel } from "./resolveRowChain.js";

export type RowState = { id?: string; blockType?: string; collapsed?: boolean };

export type OpenRow = {
  readonly id: string;
  readonly blockType?: string;
  readonly fieldWithinParentRow: string;
};

export type OpenRows = readonly OpenRow[];

const ROW_PATH = /\.\d+$/u;

export const rowsOf = (fields: FormState, fieldPath: string): RowState[] | undefined =>
  fields[fieldPath]?.rows as RowState[] | undefined;

export const rowCountOf = (fields: FormState, fieldPath: string): number | undefined =>
  rowsOf(fields, fieldPath)?.length;

export const blockTypeOf = (
  fields: FormState,
  { fieldPath, rowIndex, rowPath }: { fieldPath: string; rowIndex: number; rowPath: string }
): string | undefined => {
  const fromRows = rowsOf(fields, fieldPath)?.[rowIndex]?.blockType;
  const fromField = fields[`${rowPath}.blockType`]?.value;
  return fromRows ?? (typeof fromField === "string" ? fromField : undefined);
};

export const withRowCollapsed = (rows: RowState[], rowId: string): RowState[] =>
  rows.map((row) => (row.id === rowId ? { ...row, collapsed: true } : row));

const pathPrefixes = (path: string): string[] => {
  const segments = path.split(".");
  return segments.map((_, index) => segments.slice(0, index + 1).join("."));
};

const directTextValues = (fields: FormState, rowPath: string): string[] => {
  const childPrefix = `${rowPath}.`;
  const values: string[] = [];
  for (const [path, field] of Object.entries(fields)) {
    const { value } = field as { value?: unknown };
    const isDirectChild =
      path.startsWith(childPrefix) && !path.slice(childPrefix.length).includes(".");
    if (isDirectChild && (typeof value === "string" || typeof value === "number")) {
      values.push(`${path}=${value}`);
    }
  }
  return values;
};

export const openRowsSignature = (
  fields: FormState,
  deepestRowPath: string | undefined
): string => {
  if (!deepestRowPath) {
    return "";
  }
  const parts: string[] = [];
  for (const prefix of pathPrefixes(deepestRowPath)) {
    const rows = rowsOf(fields, prefix);
    if (rows) {
      parts.push(`${prefix}=${rows.map((row) => `${row.id}:${row.blockType ?? ""}`).join(",")}`);
    }
    if (ROW_PATH.test(prefix)) {
      parts.push(...directTextValues(fields, prefix));
    }
  }
  return parts.join("|");
};

export const openRowsOf = (
  levels: readonly Pick<RowLevel, "fieldPath" | "rowPath">[],
  rows: readonly RowState[]
): OpenRows =>
  levels.map((level, depth) => {
    const parentRowPath = levels[depth - 1]?.rowPath;
    const { blockType, id = "" } = rows[depth] ?? {};
    return {
      fieldWithinParentRow:
        parentRowPath === undefined
          ? level.fieldPath
          : level.fieldPath.slice(parentRowPath.length + 1),
      id,
      ...(blockType === undefined ? {} : { blockType }),
    };
  });

const ROW_IS_GONE = -1;

export const rowPathsOf = (fields: FormState, open: OpenRows): string[] => {
  const rowPaths: string[] = [];
  for (const { blockType, fieldWithinParentRow, id } of open) {
    const parentRowPath = rowPaths.at(-1);
    const fieldPath =
      parentRowPath === undefined
        ? fieldWithinParentRow
        : `${parentRowPath}.${fieldWithinParentRow}`;
    const rows = rowsOf(fields, fieldPath) ?? [];
    const rowIndex = rows.findIndex((row) => row.id === id);
    if (rowIndex === ROW_IS_GONE || rows[rowIndex]?.blockType !== blockType) {
      break;
    }
    rowPaths.push(`${fieldPath}.${rowIndex}`);
  }
  return rowPaths;
};

export const keepFirstRows = (open: OpenRows, keep: number): OpenRows | null =>
  keep > 0 ? open.slice(0, keep) : null;
