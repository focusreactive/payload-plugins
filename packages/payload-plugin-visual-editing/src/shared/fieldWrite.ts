import type { EditableSchema } from "./editableSchema/editableSchema.js";
import type { FieldStep } from "./fieldKey.js";
import type { VeEditedField, VeEditorState } from "./protocol.js";
import type { FixedNode } from "./richText/editableNodes.js";
import type { VeRichTextFormats } from "./richText/formats.js";

import {
  isRichTextAt,
  textFieldTypeAt,
  uploadCollectionAt,
} from "./editableSchema/editableSchema.js";
import { editedTextOf } from "./fieldEdit.js";
import { editedStateOf } from "./richText/editedState.js";
import { allowedFormatsOf } from "./richText/formats.js";
import { rootOf } from "./richText/editorNodes.js";
import { isEditorStateTree } from "./richText/editorStateTree.js";
import { idOf } from "./veDocument.js";

export type HeldField = { steps: readonly FieldStep[]; value: unknown };

export type IsOfKind = (schema: EditableSchema, steps: readonly FieldStep[]) => boolean;

export interface FieldHolder<Held extends HeldField, Written> {
  readonly schema: EditableSchema;
  readonly locale?: string | undefined;
  fieldAt(key: string, isOfKind: IsOfKind): Held | null;
  takesEveryDocument(field: Held): boolean;
  written(field: Held, value: unknown): Written | null;
}

export type WrittenField = Pick<VeEditedField, "key" | "locale">;

export type HeldUpload<Held> = { collection: string; field: Held };

export type HeldRichText<Held> = { field: Held; value: VeEditorState | null };

export type RichTextWrite = {
  state: VeEditorState;
  formats: VeRichTextFormats;
  shown?: VeEditorState | null;
  remembered?: readonly FixedNode[];
};

const isOfAnotherLocale = (edited: string | undefined, held: string | undefined): boolean =>
  Boolean(held) && edited !== held;

const heldFieldOf = <Held extends HeldField, Written>(
  holder: FieldHolder<Held, Written>,
  { key, locale }: WrittenField,
  isOfKind: IsOfKind
): Held | null => (isOfAnotherLocale(locale, holder.locale) ? null : holder.fieldAt(key, isOfKind));

const isTextField: IsOfKind = (schema, steps) => textFieldTypeAt(schema, steps) !== null;

const mayHoldText = (value: unknown): boolean =>
  typeof value === "string" || value === null || value === undefined;

export const textWrittenInto = <Held extends HeldField, Written>(
  holder: FieldHolder<Held, Written>,
  field: WrittenField,
  text: string
): Written | null => {
  const held = heldFieldOf(holder, field, isTextField);
  const fieldType = held && textFieldTypeAt(holder.schema, held.steps);
  if (!held || !fieldType || !mayHoldText(held.value)) return null;
  return holder.written(held, editedTextOf(fieldType, text));
};

const takesOneUpload: IsOfKind = (schema, steps) => uploadCollectionAt(schema, steps) !== null;

const mayHoldOneDocument = (value: unknown): boolean =>
  idOf(value) !== null || value === null || value === undefined;

export const uploadOf = <Held extends HeldField, Written>(
  holder: FieldHolder<Held, Written>,
  field: WrittenField
): HeldUpload<Held> | null => {
  const held = heldFieldOf(holder, field, takesOneUpload);
  const collection = held && uploadCollectionAt(holder.schema, held.steps);
  if (!held || !collection || !mayHoldOneDocument(held.value)) return null;
  return holder.takesEveryDocument(held) ? { collection, field: held } : null;
};

export const uploadWrittenInto = <Held extends HeldField, Written>(
  holder: FieldHolder<Held, Written>,
  field: WrittenField,
  mediaId: number | string
): Written | null => {
  const upload = uploadOf(holder, field);
  return upload && holder.written(upload.field, mediaId);
};

const mayHoldRichText = (value: unknown): boolean =>
  rootOf(value) !== null || value === null || value === undefined;

export const richTextOf = <Held extends HeldField, Written>(
  holder: FieldHolder<Held, Written>,
  field: WrittenField
): HeldRichText<Held> | null => {
  const held = heldFieldOf(holder, field, isRichTextAt);
  if (!held || !isRichTextAt(holder.schema, held.steps) || !mayHoldRichText(held.value)) {
    return null;
  }
  return { field: held, value: isEditorStateTree(held.value) ? held.value : null };
};

export const richTextWrittenInto = <Held extends HeldField, Written>(
  holder: FieldHolder<Held, Written>,
  field: WrittenField,
  { formats, remembered, shown, state }: RichTextWrite
): Written | null => {
  const held = richTextOf(holder, field);
  const shownState = shown ?? held?.value;
  if (!held || !shownState) return null;
  const edited = editedStateOf(state, {
    formats: allowedFormatsOf(formats, held.field.value),
    shown: shownState,
    stored: held.field.value,
    ...(remembered && { remembered }),
  });
  return edited && holder.written(held.field, edited);
};
