import type { FormState } from "payload";

import type { ReferencedBlocks, SchemaField } from "../../shared/editableSchema/schemaOfFields.js";
import type { PlainObject } from "../../shared/plainObject.js";
import type { VeRowsKind } from "../../shared/protocol.js";

import { FIELD_PATH_SEPARATOR, isRowIndex, pathOf } from "../../shared/fieldKey.js";
import { holdsALocalizedField } from "../../shared/localizedFields.js";
import { isPlainObject } from "../../shared/plainObject.js";
import {
  declaredBlocksOf,
  holdsNamedFields,
  holdsRows,
  listOf,
} from "../../shared/rowsFieldSchema.js";
import { namedFieldAt } from "./fieldInTheSchema.js";

export type RowsFieldConfig = {
  kind: VeRowsKind;
  minRows: number;
  maxRows: number | null;
  readOnly: boolean;
  isSortable: boolean;
  blocks: readonly PlainObject[];
  fieldsOfAnArrayRow: readonly unknown[];
  schemaPath: string;
  holdsValuesOfOtherLocales: boolean;
};

type Walked = {
  fields: readonly unknown[];
  rowsField: PlainObject | null;
  readOnly: boolean;
  isOfOneLocale: boolean;
  schemaPath: string;
};

const isReadOnly = ({ admin }: PlainObject): boolean =>
  isPlainObject(admin) && admin.readOnly === true;

const isSortable = ({ admin }: PlainObject): boolean =>
  !isPlainObject(admin) || admin.isSortable !== false;

const blockOf = (
  rowsField: PlainObject,
  blockType: string | undefined,
  referencedBlocks: ReferencedBlocks
): PlainObject | null =>
  declaredBlocksOf(rowsField, referencedBlocks).find(({ slug }) => slug === blockType) ?? null;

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
    schemaPath: entity.slug,
  };

  for (const [position, segment] of segments.entries()) {
    if (!walked) return null;
    const { fields, isOfOneLocale, readOnly, rowsField, schemaPath }: Walked = walked;
    if (rowsField) {
      const rows = formState[pathOf(segments.slice(0, position))]?.rows;
      const blockType = isRowIndex(segment) ? rows?.[Number(segment)]?.blockType : undefined;
      const rowFields = fieldsOfRow(rowsField, blockType, referencedBlocks);
      walked = rowFields && {
        fields: rowFields,
        isOfOneLocale,
        readOnly,
        rowsField: null,
        schemaPath: blockType === undefined ? schemaPath : pathOf([schemaPath, blockType]),
      };
      continue;
    }
    const found = namedFieldAt(fields, segment, {
      parentIndexPath: "",
      parentSchemaPath: schemaPath,
    });
    const field = found?.field ?? null;
    const holdsFields = field !== null && holdsNamedFields(field);
    const isRowsField = field !== null && holdsRows(field);
    walked =
      found && field && (holdsFields || isRowsField)
        ? {
            fields: holdsFields ? listOf(field.fields) : [],
            isOfOneLocale: isOfOneLocale || field.localized === true,
            readOnly: readOnly || isReadOnly(field),
            rowsField: isRowsField ? field : null,
            schemaPath: found.schemaPath,
          }
        : null;
  }

  const rowsField = walked?.rowsField;
  if (!walked || !rowsField) return null;
  return {
    blocks: declaredBlocksOf(rowsField, referencedBlocks),
    fieldsOfAnArrayRow: rowsField.type === "array" ? listOf(rowsField.fields) : [],
    holdsValuesOfOtherLocales:
      !walked.isOfOneLocale && holdsALocalizedField([rowsField], referencedBlocks),
    isSortable: isSortable(rowsField),
    kind: rowsField.type === "blocks" ? "blocks" : "array",
    maxRows: limitOf(rowsField.maxRows),
    minRows: limitOf(rowsField.minRows) ?? 0,
    readOnly: walked.readOnly,
    schemaPath: walked.schemaPath,
  };
}
