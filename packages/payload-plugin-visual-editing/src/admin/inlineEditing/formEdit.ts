import type { FormState, SanitizedDocumentPermissions } from "payload";

import type { EditableSchema } from "../../shared/editableSchema/editableSchema.js";
import type { FieldHolder, IsOfKind } from "../../shared/fieldWrite.js";
import type { VeFieldEdit, VeLiveDocument } from "../../shared/protocol.js";
import type { FormField } from "../instantPreview/formFields.js";

import { textWrittenInto } from "../../shared/fieldWrite.js";
import { readFormFields } from "../instantPreview/formFields.js";
import { mayUpdateFieldAt } from "./fieldPermissions.js";

export type FormEdit = { path: string; value: unknown };

export type OpenForm = {
  document: VeLiveDocument;
  editableSchema: EditableSchema;
  formState: FormState;
  permissions: SanitizedDocumentPermissions | undefined;
};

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

export const formEditOf = (edit: VeFieldEdit, openForm: OpenForm): FormEdit | null =>
  textWrittenInto(fieldsOfForm(openForm), edit, edit.value);
