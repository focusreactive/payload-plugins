import type { EditableSchema } from "../../shared/editableSchema/editableSchema.js";
import type { FieldStep } from "../../shared/fieldKey.js";
import type { FieldHolder } from "../../shared/fieldWrite.js";
import type { PlainObject } from "../../shared/plainObject.js";
import type { VeEditorState } from "../../shared/protocol.js";

import {
  holdsFieldsAt,
  isRichTextAt,
  textFieldTypeAt,
  uploadCollectionAt,
} from "../../shared/editableSchema/editableSchema.js";
import { FIELD_PATH_SEPARATOR } from "../../shared/fieldKey.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { isEditorStateTree } from "../../shared/richText/editorStateTree.js";
import { idOf } from "../../shared/veDocument.js";

export type EditedField = { name: string; value: unknown };

type Segment = number | string;

type Walked = { path: readonly Segment[]; steps: readonly FieldStep[]; value: unknown };

const startOf = (document: unknown): Walked => ({ path: [], steps: [], value: document });

const intoRow = ({ path, steps, value }: Walked, rowId: string): Walked | null => {
  const rows = Array.isArray(value) ? value : [];
  const index = rows.findIndex((row) => isPlainObject(row) && String(row.id) === rowId);
  const row: unknown = rows[index];
  if (!isPlainObject(row)) return null;
  const { blockType } = row;
  const step = typeof blockType === "string" ? { blockType, rowId } : { rowId };
  return { path: [...path, index], steps: [...steps, step], value: row };
};

const intoField = ({ path, steps, value }: Walked, name: string): Walked | null => {
  if (!isPlainObject(value)) return null;
  return {
    path: [...path, name],
    steps: [...steps, { name }],
    value: Object.hasOwn(value, name) ? value[name] : undefined,
  };
};

const walkTo = (document: unknown, key: string): Walked | null =>
  key
    .split(FIELD_PATH_SEPARATOR)
    .reduce<Walked | null>(
      (walked, segment) =>
        walked &&
        (Array.isArray(walked.value) ? intoRow(walked, segment) : intoField(walked, segment)),
      startOf(document)
    );

const withValueAt = (holder: unknown, path: readonly Segment[], value: unknown): unknown => {
  const [segment, ...rest] = path;
  if (segment === undefined) return value;
  if (Array.isArray(holder)) {
    return holder.map((item: unknown, index) =>
      index === segment ? withValueAt(item, rest, value) : item
    );
  }
  const fields: PlainObject = isPlainObject(holder) ? holder : {};
  return { ...fields, [segment]: withValueAt(fields[segment], rest, value) };
};

export const showsText = (document: unknown, schema: EditableSchema, key: string): boolean => {
  const walked = walkTo(document, key);
  return (
    walked !== null &&
    typeof walked.value === "string" &&
    textFieldTypeAt(schema, walked.steps) !== null
  );
};

const fieldWith = (document: unknown, { path }: Walked, value: unknown): EditedField | null => {
  const [name, ...rest] = path;
  if (typeof name !== "string" || !isPlainObject(document)) return null;
  return { name, value: withValueAt(document[name], rest, value) };
};

export const storedFieldsOf = (
  document: unknown,
  schema: EditableSchema,
  locale?: string
): FieldHolder<Walked, EditedField> => ({
  fieldAt: (key) => walkTo(document, key),
  locale,
  schema,
  takesEveryDocument: () => true,
  written: (walked, value) => fieldWith(document, walked, value),
});

export const shownUploadCollectionOf = (
  document: unknown,
  schema: EditableSchema,
  key: string
): string | null => {
  const walked = walkTo(document, key);
  return walked && idOf(walked.value) !== null ? uploadCollectionAt(schema, walked.steps) : null;
};

export type ShownRichText = { steps: readonly FieldStep[]; value: VeEditorState };

export const shownRichTextOf = (
  document: unknown,
  schema: EditableSchema,
  key: string
): ShownRichText | null => {
  const walked = walkTo(document, key);
  if (!walked || !isRichTextAt(schema, walked.steps)) return null;
  return isEditorStateTree(walked.value) ? { steps: walked.steps, value: walked.value } : null;
};

const holdsNoRowsYet = ({ steps, value }: Walked): boolean =>
  steps.length > 0 && (Array.isArray(value) || value === undefined || value === null);

export const missingRowOf = (
  document: unknown,
  schema: EditableSchema,
  key: string
): string | null => {
  const segments = key.split(FIELD_PATH_SEPARATOR);
  let walked = startOf(document);
  for (const [index, segment] of segments.entries()) {
    const next = Array.isArray(walked.value)
      ? intoRow(walked, segment)
      : intoField(walked, segment);
    if (!next) {
      return holdsNoRowsYet(walked) && holdsFieldsAt(schema, walked.steps)
        ? segments.slice(0, index + 1).join(FIELD_PATH_SEPARATOR)
        : null;
    }
    walked = next;
  }
  return null;
};

export const holdsRowAt = (document: unknown, rowKey: string): boolean =>
  walkTo(document, rowKey) !== null;
