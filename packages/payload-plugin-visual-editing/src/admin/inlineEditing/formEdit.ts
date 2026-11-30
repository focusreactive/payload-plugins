import type { FormState, SanitizedDocumentPermissions } from "payload";

import type { EditableSchema } from "../../shared/editableSchema/editableSchema.js";
import type { FieldHolder, IsOfKind } from "../../shared/fieldWrite.js";
import type { VeEditedField, VeFieldEdit, VeLiveDocument } from "../../shared/protocol.js";
import type { FormField } from "../instantPreview/formFields.js";

import { readEditedField, readFieldEdit } from "../../shared/fieldEdit.js";
import { textWrittenInto } from "../../shared/fieldWrite.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { VE_FIELD_EDIT_TYPE, VE_RICH_TEXT_EDIT_TYPE } from "../../shared/protocol.js";
import { documentAddressOf } from "../../shared/veDocument.js";
import { readFormFields } from "../instantPreview/formFields.js";
import { mayUpdateFieldAt } from "./fieldPermissions.js";

export type FormEdit = { path: string; value: unknown };

export type OpenForm = {
  document: VeLiveDocument;
  editableSchema: EditableSchema;
  formState: FormState;
  permissions: SanitizedDocumentPermissions | undefined;
};

const isOfTheDocument = (field: VeEditedField, document: VeLiveDocument): boolean =>
  documentAddressOf(field) === documentAddressOf(document);

export const messageOfDocument = <Field extends VeEditedField>(
  data: unknown,
  type: string,
  document: VeLiveDocument,
  read: (data: unknown) => Field | null
): Field | null => {
  if (!isPlainObject(data) || data.type !== type) return null;
  const field = read(data);
  return field && isOfTheDocument(field, document) ? field : null;
};

export const fieldOfDocument = (
  data: unknown,
  type: string,
  document: VeLiveDocument
): VeEditedField | null => messageOfDocument(data, type, document, readEditedField);

const updatableFormFieldOf = (
  key: string,
  { editableSchema, formState, permissions }: OpenForm,
  isOfKind: IsOfKind
): FormField | null => {
  const field = readFormFields(formState, editableSchema, isOfKind).find(
    (candidate) => candidate.key === key
  );
  return field && mayUpdateFieldAt(permissions, field.steps) ? field : null;
};

export const fieldsOfForm = (openForm: OpenForm): FieldHolder<FormField, FormEdit> => ({
  fieldAt: (key, isOfKind) => updatableFormFieldOf(key, openForm, isOfKind),
  locale: openForm.document.locale,
  schema: openForm.editableSchema,
  takesEveryDocument: ({ formPath }) => openForm.formState[formPath]?.filterOptions === undefined,
  written: ({ formPath }, value) => ({ path: formPath, value }),
});

export const editOfDocument = (data: unknown, document: VeLiveDocument): VeFieldEdit | null =>
  messageOfDocument(data, VE_FIELD_EDIT_TYPE, document, readFieldEdit);

const EDITS_OF_A_FORM: ReadonlySet<unknown> = new Set([VE_FIELD_EDIT_TYPE, VE_RICH_TEXT_EDIT_TYPE]);

export function editOfAnotherDocument(
  data: unknown,
  document: VeLiveDocument
): VeEditedField | null {
  if (!isPlainObject(data) || !EDITS_OF_A_FORM.has(data.type)) return null;
  const field = readEditedField(data);
  return field && !isOfTheDocument(field, document) ? field : null;
}

export const formEditOf = (edit: VeFieldEdit, openForm: OpenForm): FormEdit | null =>
  textWrittenInto(fieldsOfForm(openForm), edit, edit.value);
