import type { PlainObject } from "../../shared/plainObject.js";
import type { VeRowsField } from "../../shared/protocol.js";
import type { BlocksBySlug } from "../../shared/rowsFieldSchema.js";
import type { RowsOfAField, StoredRow } from "../../shared/rowWrite.js";

import { FIELD_PATH_SEPARATOR, isRowIndex } from "../../shared/fieldKey.js";
import { isPlainObject } from "../../shared/plainObject.js";
import {
  declaredBlocksOf,
  holdsNamedFields,
  holdsRows,
  listOf,
  namedFieldIn,
  slugOfBlock,
} from "../../shared/rowsFieldSchema.js";

type StepToRows = string | number;

export type StoredRows = {
  config: PlainObject;
  siblingData: unknown;
  field: RowsOfAField;
  blocks: readonly PlainObject[];
  rows: StoredRow[];
  readOnly: boolean;
  topLevelName: string;
  stepsBelowTheTop: readonly StepToRows[];
};

type Walked = {
  fields: readonly unknown[];
  value: unknown;
  holder: unknown;
  rowsField: PlainObject | null;
  readOnly: boolean;
  steps: readonly StepToRows[];
};

const VISIBILITY_FIELD_TYPE = "checkbox";

const isLocked = ({ admin }: PlainObject): boolean =>
  isPlainObject(admin) && (admin.readOnly === true || admin.disabled === true);

const isSortable = ({ admin }: PlainObject): boolean =>
  !isPlainObject(admin) || admin.isSortable !== false;

const limitOf = (limit: unknown): number | null => (typeof limit === "number" ? limit : null);

const rowsOf = (value: unknown): StoredRow[] =>
  Array.isArray(value) ? value.filter(isPlainObject) : [];

const holdsVisibility = (fields: unknown, name: string | null): boolean => {
  const field = name === null ? null : namedFieldIn(listOf(fields), name);
  return field !== null && field.type === VISIBILITY_FIELD_TYPE && !isLocked(field);
};

const rowAt = (rows: readonly StoredRow[], segment: string, isById: boolean): number =>
  isById || !isRowIndex(segment)
    ? rows.findIndex(({ id }) => String(id) === segment)
    : Number(segment);

const intoARow = (
  walked: Walked,
  rowsField: PlainObject,
  segment: string,
  isById: boolean,
  referencedBlocks: BlocksBySlug
): Walked | null => {
  const rows = rowsOf(walked.value);
  const index = rowAt(rows, segment, isById);
  const row = rows[index];
  if (!row) return null;
  const block = declaredBlocksOf(rowsField, referencedBlocks).find(
    (declared) => slugOfBlock(declared) === row.blockType
  );
  const fields = rowsField.type === "array" ? rowsField.fields : block?.fields;
  if (fields === undefined) return null;
  return {
    fields: listOf(fields),
    readOnly: walked.readOnly,
    rowsField: null,
    holder: rows,
    steps: [...walked.steps, index],
    value: row,
  };
};

const intoAField = (walked: Walked, segment: string): Walked | null => {
  const field = namedFieldIn(walked.fields, segment);
  if (!field || !(holdsNamedFields(field) || holdsRows(field))) return null;
  return {
    fields: holdsNamedFields(field) ? listOf(field.fields) : [],
    readOnly: walked.readOnly || isLocked(field),
    rowsField: holdsRows(field) ? field : null,
    holder: walked.value,
    steps: [...walked.steps, segment],
    value: isPlainObject(walked.value) ? walked.value[segment] : undefined,
  };
};

export const storedRowsAt = (
  fields: readonly unknown[],
  stored: unknown,
  { key, path }: VeRowsField,
  referencedBlocks: BlocksBySlug,
  visibilityField: string | null
): StoredRows | null => {
  const isById = key !== undefined;
  let walked: Walked | null = {
    fields,
    holder: stored,
    readOnly: false,
    rowsField: null,
    steps: [],
    value: stored,
  };
  for (const segment of (key ?? path).split(FIELD_PATH_SEPARATOR)) {
    if (!walked) return null;
    walked = walked.rowsField
      ? intoARow(walked, walked.rowsField, segment, isById, referencedBlocks)
      : intoAField(walked, segment);
  }
  const rowsField = walked?.rowsField;
  const [topLevelName, ...stepsBelowTheTop] = walked?.steps ?? [];
  if (!walked || !rowsField || typeof topLevelName !== "string") return null;
  const blocks = declaredBlocksOf(rowsField, referencedBlocks);
  const kind = rowsField.type === "blocks" ? "blocks" : "array";
  return {
    blocks,
    config: rowsField,
    field: {
      blockSlugs: blocks.map(slugOfBlock),
      hidableBlockSlugs: blocks
        .filter((block) => holdsVisibility(block.fields, visibilityField))
        .map(slugOfBlock),
      isHidableArray: kind === "array" && holdsVisibility(rowsField.fields, visibilityField),
      isSortable: isSortable(rowsField),
      kind,
      maxRows: limitOf(rowsField.maxRows),
      minRows: limitOf(rowsField.minRows) ?? 0,
      visibilityField,
    },
    readOnly: walked.readOnly,
    rows: rowsOf(walked.value),
    siblingData: walked.holder,
    stepsBelowTheTop,
    topLevelName,
  };
};

const withValueAt = (holder: unknown, steps: readonly StepToRows[], value: unknown): unknown => {
  const [step, ...deeper] = steps;
  if (step === undefined) return value;
  if (typeof step === "number") {
    return listOf(holder).map((entry, index) =>
      index === step ? withValueAt(entry, deeper, value) : entry
    );
  }
  const held = isPlainObject(holder) ? holder : {};
  return { ...held, [step]: withValueAt(held[step], deeper, value) };
};

export const topLevelValueWith = (
  stored: unknown,
  { stepsBelowTheTop, topLevelName }: StoredRows,
  rows: readonly StoredRow[]
): unknown => {
  const topLevel = isPlainObject(stored) ? stored[topLevelName] : undefined;
  return withValueAt(topLevel, stepsBelowTheTop, rows);
};
