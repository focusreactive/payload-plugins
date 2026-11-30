import type { FormState, SanitizedDocumentPermissions } from "payload";

import type { EditableSchema } from "../../shared/editableSchema/editableSchema.js";
import type { VeEditedField, VeFieldEdit, VeLiveDocument } from "../../shared/protocol.js";
import type { FormField } from "../instantPreview/formFields.js";

import { textFieldTypeAt } from "../../shared/editableSchema/editableSchema.js";
import { editedTextOf, readEditedField, readFieldEdit } from "../../shared/fieldEdit.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { VE_FIELD_EDIT_TYPE, VE_RICH_TEXT_EDIT_TYPE } from "../../shared/protocol.js";
import { documentAddressOf } from "../../shared/veDocument.js";
import { readFormFields } from "../instantPreview/formFields.js";
import { mayUpdateFieldAt } from "./fieldPermissions.js";

export type FormEdit = { path: string; value: string };

export type OpenForm = {
  document: VeLiveDocument;
  editableSchema: EditableSchema;
  formState: FormState;
  permissions: SanitizedDocumentPermissions | undefined;
};

export const isOfAnotherLocale = (editLocale: string | undefined, formLocale: string | undefined) =>
  Boolean(formLocale) && editLocale !== formLocale;

export function updatableFormFieldOf(
  key: string,
  { editableSchema, formState, permissions }: OpenForm,
  lists?: Parameters<typeof readFormFields>[2]
): FormField | null {
  const field = readFormFields(formState, editableSchema, lists).find(
    (candidate) => candidate.key === key
  );
  return field && mayUpdateFieldAt(permissions, field.steps) ? field : null;
}

export function editOfDocument(data: unknown, document: VeLiveDocument): VeFieldEdit | null {
  if (!isPlainObject(data) || data.type !== VE_FIELD_EDIT_TYPE) return null;
  const edit = readFieldEdit(data);
  return edit && documentAddressOf(edit) === documentAddressOf(document) ? edit : null;
}

const EDITS_OF_A_FORM: ReadonlySet<unknown> = new Set([VE_FIELD_EDIT_TYPE, VE_RICH_TEXT_EDIT_TYPE]);

export function editOfAnotherDocument(
  data: unknown,
  document: VeLiveDocument
): VeEditedField | null {
  if (!isPlainObject(data) || !EDITS_OF_A_FORM.has(data.type)) return null;
  const field = readEditedField(data);
  return field && documentAddressOf(field) !== documentAddressOf(document) ? field : null;
}

const mayHoldText = (value: unknown): boolean =>
  typeof value === "string" || value === null || value === undefined;

export function formEditOf(edit: VeFieldEdit, openForm: OpenForm): FormEdit | null {
  if (isOfAnotherLocale(edit.locale, openForm.document.locale)) return null;

  const field = updatableFormFieldOf(edit.key, openForm);
  const fieldType = field && textFieldTypeAt(openForm.editableSchema, field.steps);
  if (!field || !fieldType || !mayHoldText(field.value)) return null;
  return { path: field.formPath, value: editedTextOf(fieldType, edit.value) };
}
