import type { VeEditedField, VeEditorState } from "../../shared/protocol.js";
import type { VeRichTextFormats } from "../../shared/richText/formats.js";
import type { OpenForm } from "./formEdit.js";
import type { PostedRichTextEdit } from "./pageMessages.js";

import { richTextOf, richTextWrittenInto } from "../../shared/fieldWrite.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { VE_RICH_TEXT_VALUE_PATH } from "../../shared/protocol.js";
import { withoutBlockFields } from "../../shared/richText/blockNodes.js";
import { fixedNodesOf } from "../../shared/richText/editableNodes.js";
import { allowedFormatsOf, readFormats } from "../../shared/richText/formats.js";
import { editedFieldAddressOf } from "../../shared/veDocument.js";
import { fieldsOfForm } from "./formEdit.js";

export type RichTextOfForm = { path: string; value: VeEditorState };

export type BegunEdit = { formats: VeRichTextFormats; state: VeEditorState };

export type FetchEditorFormats = (field: VeEditedField) => Promise<VeRichTextFormats | null>;

export function richTextOfForm(field: VeEditedField, openForm: OpenForm): RichTextOfForm | null {
  const held = richTextOf(fieldsOfForm(openForm), field);
  return held?.value ? { path: held.field.formPath, value: held.value } : null;
}

export const stateForThePage = ({ value }: RichTextOfForm): VeEditorState =>
  withoutBlockFields(value);

const formatsOfAnswer = (answer: unknown): VeRichTextFormats | null =>
  isPlainObject(answer) ? readFormats(answer.formats) : null;

const FORMATS_KEPT_MS = 60_000;

type AskedFormats = { at: number; formats: Promise<VeRichTextFormats | null> };

// The formats are the field's configuration, not its value: one answer serves the hover that asks ahead, the
// click, and a second asker in the same tick. The map lives here, as the component that asks is rendered again.
const askedFormats = new Map<string, AskedFormats>();

const postForFormats = async (
  apiUrl: string,
  field: VeEditedField
): Promise<VeRichTextFormats | null> => {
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

export const forgetAskedFormats = (): void => askedFormats.clear();

export const fetchEditorFormatsFrom =
  (apiUrl: string): FetchEditorFormats =>
  (field) => {
    const key = `${apiUrl}|${editedFieldAddressOf(field)}`;
    const asked = askedFormats.get(key);
    if (asked && Date.now() - asked.at < FORMATS_KEPT_MS) return asked.formats;
    const formats = postForFormats(apiUrl, field).then((answer) => {
      if (answer === null && askedFormats.get(key)?.formats === formats) askedFormats.delete(key);
      return answer;
    });
    askedFormats.set(key, { at: Date.now(), formats });
    return formats;
  };

export function richTextFormEditOf(
  { field, state }: PostedRichTextEdit,
  openForm: OpenForm,
  begun: BegunEdit | null = null
): RichTextOfForm | null {
  if (!state) return null;
  const holder = fieldsOfForm(openForm);
  const written = richTextWrittenInto(holder, field, {
    formats: allowedFormatsOf(begun?.formats ?? null, richTextOf(holder, field)?.field.value),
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
