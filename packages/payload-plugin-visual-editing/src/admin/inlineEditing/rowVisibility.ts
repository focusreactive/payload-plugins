import type { FormState, Row, SanitizedDocumentPermissions } from "payload";

import type { FieldStep } from "../../shared/fieldKey.js";
import type { PlainObject } from "../../shared/plainObject.js";
import type { VeRowOperationAnswer, VeRowOptions } from "../../shared/protocol.js";
import type { RowsFieldConfig } from "./rowsFieldConfig.js";

import { pathOf } from "../../shared/fieldKey.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { refusedRows, ROWS_NOT_EDITABLE } from "../../shared/rowOperation.js";
import { listOf, namedFieldIn, slugOfBlock } from "../../shared/rowsFieldSchema.js";
import { mayUpdateFieldAt } from "./fieldPermissions.js";

type RowsForm = {
  visibilityField: string | null;
  isDisabled: boolean;
  permissions: SanitizedDocumentPermissions | undefined;
  readFormState(): FormState;
  actions: { set(args: { path: string; value: unknown }): void };
};

type HeldRows = {
  formPath: string;
  steps: readonly FieldStep[];
  rows: readonly Row[];
  config: RowsFieldConfig;
};

type VisibilityOfRows = Pick<VeRowOptions, "hidableRowIds" | "hiddenRowIds">;

const NO_ROW_IS_HIDABLE: VisibilityOfRows = { hidableRowIds: [], hiddenRowIds: [] };

const VISIBILITY_FIELD_TYPE = "checkbox";

const fieldsOfRow = ({ config }: HeldRows, { blockType }: Row): readonly unknown[] => {
  if (config.kind === "array") return config.fieldsOfAnArrayRow;
  const block = config.blocks.find((declared) => slugOfBlock(declared) === blockType);
  return block ? listOf(block.fields) : [];
};

const isLocked = ({ admin }: PlainObject): boolean =>
  isPlainObject(admin) && (admin.readOnly === true || admin.disabled === true);

const holdsVisibility = (form: RowsForm, held: HeldRows, row: Row): boolean => {
  const field =
    form.visibilityField === null
      ? null
      : namedFieldIn(fieldsOfRow(held, row), form.visibilityField);
  return field !== null && field.type === VISIBILITY_FIELD_TYPE && !isLocked(field);
};

const mayChangeVisibility = (form: RowsForm, held: HeldRows, row: Row): boolean => {
  const { isDisabled, permissions, visibilityField } = form;
  if (visibilityField === null || isDisabled || held.config.readOnly) return false;
  if (!holdsVisibility(form, held, row)) return false;
  const ofTheRow = {
    rowId: String(row.id),
    ...(row.blockType !== undefined && { blockType: row.blockType }),
  };
  return mayUpdateFieldAt(permissions, [...held.steps, ofTheRow, { name: visibilityField }]);
};

const pathOfVisibility = (held: HeldRows, rowIndex: number, name: string): string =>
  pathOf([held.formPath, String(rowIndex), name]);

export const visibilityOfRows = (form: RowsForm, held: HeldRows): VisibilityOfRows => {
  const { visibilityField } = form;
  if (visibilityField === null) return NO_ROW_IS_HIDABLE;
  const formState = form.readFormState();
  const hidable = held.rows
    .map((row, rowIndex) => ({ row, rowIndex }))
    .filter(
      ({ row, rowIndex }) =>
        mayChangeVisibility(form, held, row) &&
        formState[pathOfVisibility(held, rowIndex, visibilityField)]?.passesCondition !== false
    );
  return {
    hidableRowIds: hidable.map(({ row }) => String(row.id)),
    hiddenRowIds: hidable
      .filter(
        ({ rowIndex }) =>
          formState[pathOfVisibility(held, rowIndex, visibilityField)]?.value === true
      )
      .map(({ row }) => String(row.id)),
  };
};

export const showOrHide = (
  form: RowsForm,
  held: HeldRows,
  rowIndex: number,
  hidden: boolean
): VeRowOperationAnswer => {
  const row = held.rows[rowIndex];
  const { visibilityField } = form;
  if (!row || visibilityField === null || !mayChangeVisibility(form, held, row)) {
    return refusedRows(ROWS_NOT_EDITABLE);
  }
  const heldField = form.readFormState()[pathOfVisibility(held, rowIndex, visibilityField)];
  if (heldField?.passesCondition === false) return refusedRows(ROWS_NOT_EDITABLE);
  form.actions.set({ path: pathOfVisibility(held, rowIndex, visibilityField), value: hidden });
  return { ok: true };
};
