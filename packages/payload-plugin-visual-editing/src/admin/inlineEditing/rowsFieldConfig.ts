import type { FormState } from "payload";

import type { ReferencedBlocks, SchemaField } from "../../shared/editableSchema/schemaOfFields.js";
import type { PlainObject } from "../../shared/plainObject.js";
import type { VeRowsKind } from "../../shared/protocol.js";

import { FIELD_PATH_SEPARATOR, isRowIndex, pathOf } from "../../shared/fieldKey.js";
import { holdsALocalizedField } from "../../shared/localizedFields.js";
import { isPlainObject } from "../../shared/plainObject.js";

export type RowsFieldConfig = {
  kind: VeRowsKind;
  minRows: number;
  maxRows: number | null;
  readOnly: boolean;
  isSortable: boolean;
  blockSlugs: readonly string[];
  schemaPath: string;
  holdsValuesOfOtherLocales: boolean;
};

type Walked = {
  fields: readonly unknown[];
  rowsField: PlainObject | null;
  readOnly: boolean;
  isOfOneLocale: boolean;
  schemaSegments: readonly string[];
};

const UNNAMED_HOLDERS: ReadonlySet<unknown> = new Set(["row", "collapsible", "group", "tab"]);

const NAMED_HOLDERS: ReadonlySet<unknown> = new Set(["group", "tab"]);

const ROWS_KINDS: ReadonlySet<unknown> = new Set<VeRowsKind>(["array", "blocks"]);

const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

const isReadOnly = ({ admin }: PlainObject): boolean =>
  isPlainObject(admin) && admin.readOnly === true;

const fieldsBesideOf = (field: PlainObject): readonly unknown[] => {
  if (field.type === "tabs") {
    return listOf(field.tabs).map((tab) => (isPlainObject(tab) ? { ...tab, type: "tab" } : tab));
  }
  const isUnnamedHolder = typeof field.name !== "string" && UNNAMED_HOLDERS.has(field.type);
  return isUnnamedHolder ? listOf(field.fields) : [];
};

const namedFieldIn = (fields: readonly unknown[], name: string): PlainObject | null => {
  for (const field of fields.filter(isPlainObject)) {
    if (field.name === name) return field;
    const nested = namedFieldIn(fieldsBesideOf(field), name);
    if (nested) return nested;
  }
  return null;
};

const isSortable = ({ admin }: PlainObject): boolean =>
  !isPlainObject(admin) || admin.isSortable !== false;

const blocksOf = (
  { blockReferences, blocks }: PlainObject,
  referencedBlocks: ReferencedBlocks
): PlainObject[] =>
  [...listOf(blockReferences), ...listOf(blocks)]
    .map((block) => (typeof block === "string" ? referencedBlocks[block] : block))
    .filter(isPlainObject);

const blockOf = (
  rowsField: PlainObject,
  blockType: string | undefined,
  referencedBlocks: ReferencedBlocks
): PlainObject | null =>
  blocksOf(rowsField, referencedBlocks).find(({ slug }) => slug === blockType) ?? null;

const fieldsOfRow = (
  rowsField: PlainObject,
  blockType: string | undefined,
  referencedBlocks: ReferencedBlocks
): readonly unknown[] | null => {
  if (rowsField.type === "array") return listOf(rowsField.fields);
  const block = blockOf(rowsField, blockType, referencedBlocks);
  return block && listOf(block.fields);
};

const limitOf = (limit: unknown): number | null => (typeof limit === "number" ? limit : null);

export function rowsFieldConfigAt(
  entity: { slug: string; fields: readonly SchemaField[] },
  formPath: string,
  formState: FormState,
  referencedBlocks: ReferencedBlocks
): RowsFieldConfig | null {
  const segments = formPath.split(FIELD_PATH_SEPARATOR);
  let walked: Walked | null = {
    fields: entity.fields,
    isOfOneLocale: false,
    readOnly: false,
    rowsField: null,
    schemaSegments: [entity.slug],
  };

  for (const [position, segment] of segments.entries()) {
    if (!walked) return null;
    const { fields, isOfOneLocale, readOnly, rowsField, schemaSegments }: Walked = walked;
    if (rowsField) {
      const rows = formState[pathOf(segments.slice(0, position))]?.rows;
      const blockType = isRowIndex(segment) ? rows?.[Number(segment)]?.blockType : undefined;
      const rowFields = fieldsOfRow(rowsField, blockType, referencedBlocks);
      walked = rowFields && {
        fields: rowFields,
        isOfOneLocale,
        readOnly,
        rowsField: null,
        schemaSegments: blockType === undefined ? schemaSegments : [...schemaSegments, blockType],
      };
      continue;
    }
    const field = namedFieldIn(fields, segment);
    const holdsFields = field !== null && NAMED_HOLDERS.has(field.type);
    const holdsRows = field !== null && ROWS_KINDS.has(field.type);
    walked =
      field && (holdsFields || holdsRows)
        ? {
            fields: holdsFields ? listOf(field.fields) : [],
            isOfOneLocale: isOfOneLocale || field.localized === true,
            readOnly: readOnly || isReadOnly(field),
            rowsField: holdsRows ? field : null,
            schemaSegments: [...schemaSegments, segment],
          }
        : null;
  }

  const rowsField = walked?.rowsField;
  if (!walked || !rowsField) return null;
  return {
    blockSlugs: blocksOf(rowsField, referencedBlocks).flatMap(({ slug }) =>
      typeof slug === "string" ? [slug] : []
    ),
    holdsValuesOfOtherLocales:
      !walked.isOfOneLocale && holdsALocalizedField([rowsField], referencedBlocks),
    isSortable: isSortable(rowsField),
    kind: rowsField.type === "blocks" ? "blocks" : "array",
    maxRows: limitOf(rowsField.maxRows),
    minRows: limitOf(rowsField.minRows) ?? 0,
    readOnly: walked.readOnly,
    schemaPath: pathOf(walked.schemaSegments),
  };
}
