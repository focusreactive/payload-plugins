import type { FormState } from "payload";

import { BLOCK_TYPE_KEY } from "../../documentValues";
import type { Row } from "../../pageTemplates/types";

export type BuildRowState = (schemaPath: string, row: Row) => Promise<FormState>;

export interface RowsForm {
  rowCount: (path: string) => number;
  removeFieldRow: (args: { path: string; rowIndex: number }) => void;
  addFieldRow: (args: {
    blockType: string;
    path: string;
    rowIndex: number;
    schemaPath: string;
    subFieldState: FormState;
  }) => void;
}

interface BuiltRow {
  blockType: string;
  subFieldState: FormState;
}

interface BuiltField {
  path: string;
  schemaPath: string;
  rows: BuiltRow[];
  existingRows: number;
}

const BLOCK_NAME_KEY = "blockName";

const withBlockName = (state: FormState, row: Row): FormState => {
  const name = row[BLOCK_NAME_KEY];
  return typeof name === "string" && name !== ""
    ? { ...state, [BLOCK_NAME_KEY]: { initialValue: name, value: name, valid: true } }
    : state;
};

const builtRow = async (build: BuildRowState, schemaPath: string, row: Row): Promise<BuiltRow> => {
  const blockType = String(row[BLOCK_TYPE_KEY]);
  const state = await build(`${schemaPath}.${blockType}`, row);
  return { blockType, subFieldState: withBlockName(state, row) };
};

const schemaPathOf = (schemaPaths: Record<string, string>, path: string): string => {
  const schemaPath = Object.hasOwn(schemaPaths, path) ? schemaPaths[path] : undefined;
  if (schemaPath === undefined) throw new Error(`No schema path for the field "${path}"`);
  return schemaPath;
};

const builtFields = (
  form: RowsForm,
  build: BuildRowState,
  rows: Record<string, Row[]>,
  schemaPaths: Record<string, string>
): Promise<BuiltField[]> =>
  Promise.all(
    Object.entries(rows).map(async ([path, fieldRows]) => {
      const schemaPath = schemaPathOf(schemaPaths, path);
      return {
        path,
        schemaPath,
        rows: await Promise.all(fieldRows.map((row) => builtRow(build, schemaPath, row))),
        existingRows: form.rowCount(path),
      };
    })
  );

const replaceRows = (form: RowsForm, { path, schemaPath, rows, existingRows }: BuiltField) => {
  for (let rowIndex = existingRows - 1; rowIndex >= 0; rowIndex -= 1) {
    form.removeFieldRow({ path, rowIndex });
  }
  for (const [rowIndex, { blockType, subFieldState }] of rows.entries()) {
    form.addFieldRow({ blockType, path, rowIndex, schemaPath, subFieldState });
  }
};

export const applyRowsToForm = async (
  form: RowsForm,
  build: BuildRowState,
  rows: Record<string, Row[]>,
  schemaPaths: Record<string, string>
): Promise<void> => {
  const fields = await builtFields(form, build, rows, schemaPaths);
  for (const field of fields) replaceRows(form, field);
};
