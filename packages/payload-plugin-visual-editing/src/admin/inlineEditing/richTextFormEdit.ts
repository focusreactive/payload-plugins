import type { VeEditedField, VeEditorState, VeLiveDocument } from "../../shared/protocol.js";
import type { VeRichTextFormats } from "../../shared/richText/formats.js";
import type { OpenForm } from "./formEdit.js";

import { readRichTextEdit } from "../../shared/fieldEdit.js";
import { richTextOf, richTextWrittenInto } from "../../shared/fieldWrite.js";
import { isPlainObject } from "../../shared/plainObject.js";
import {
  VE_RICH_TEXT_EDIT_ENDED_TYPE,
  VE_RICH_TEXT_EDIT_TYPE,
  VE_RICH_TEXT_STATE_REQUEST_TYPE,
  VE_RICH_TEXT_VALUE_PATH,
} from "../../shared/protocol.js";
import { withoutBlockFields } from "../../shared/richText/blockNodes.js";
import { fixedNodesOf } from "../../shared/richText/editableNodes.js";
import { NO_FORMATS, readFormats } from "../../shared/richText/formats.js";
import { editedFieldAddressOf } from "../../shared/veDocument.js";
import { fieldOfDocument, fieldsOfForm } from "./formEdit.js";

export type RichTextOfForm = { path: string; value: VeEditorState };

export type PostedRichTextEdit = { field: VeEditedField; state: VeEditorState | null };

export type BegunEdit = { formats: VeRichTextFormats; state: VeEditorState };

export type FetchEditorFormats = (field: VeEditedField) => Promise<VeRichTextFormats | null>;

export const stateRequestOfDocument = (
  data: unknown,
  document: VeLiveDocument
): VeEditedField | null => fieldOfDocument(data, VE_RICH_TEXT_STATE_REQUEST_TYPE, document);

export const endedEditOfDocument = (
  data: unknown,
  document: VeLiveDocument
): VeEditedField | null => fieldOfDocument(data, VE_RICH_TEXT_EDIT_ENDED_TYPE, document);

export function richTextEditOfDocument(
  data: unknown,
  document: VeLiveDocument
): PostedRichTextEdit | null {
  const field = fieldOfDocument(data, VE_RICH_TEXT_EDIT_TYPE, document);
  return field && { field, state: readRichTextEdit(data)?.state ?? null };
}

export function richTextOfForm(field: VeEditedField, openForm: OpenForm): RichTextOfForm | null {
  const held = richTextOf(fieldsOfForm(openForm), field);
  return held?.value ? { path: held.field.formPath, value: held.value } : null;
}

export const stateForThePage = ({ value }: RichTextOfForm): VeEditorState =>
  withoutBlockFields(value);

const formatsOfAnswer = (answer: unknown): VeRichTextFormats | null =>
  isPlainObject(answer) ? readFormats(answer.formats) : null;

export const fetchEditorFormatsFrom =
  (apiUrl: string): FetchEditorFormats =>
  async (field) => {
    try {
      const response = await fetch(`${apiUrl}${VE_RICH_TEXT_VALUE_PATH}`, {
        body: JSON.stringify(field),
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      return response.ok ? formatsOfAnswer(await response.json()) : null;
    } catch {
      return null;
    }
  };

export function richTextFormEditOf(
  { field, state }: PostedRichTextEdit,
  openForm: OpenForm,
  begun: BegunEdit | null = null
): RichTextOfForm | null {
  if (!state) return null;
  const written = richTextWrittenInto(fieldsOfForm(openForm), field, {
    formats: begun?.formats ?? NO_FORMATS,
    shown: begun?.state ?? null,
    state,
    ...(begun && { remembered: fixedNodesOf(begun.state) }),
  });
  return written && { path: written.path, value: written.value as VeEditorState };
}

export type RunningEdits = {
  answered(field: VeEditedField, begun: BegunEdit): void;
  beginningOf(field: VeEditedField): BegunEdit | null;
  ended(field: VeEditedField): void;
  forget(): void;
};

export function createRunningEdits(): RunningEdits {
  const begunEdits = new Map<string, BegunEdit>();
  return {
    answered(field, begun) {
      begunEdits.set(editedFieldAddressOf(field), begun);
    },
    beginningOf: (field) => begunEdits.get(editedFieldAddressOf(field)) ?? null,
    ended(field) {
      begunEdits.delete(editedFieldAddressOf(field));
    },
    forget() {
      begunEdits.clear();
    },
  };
}
