import { type VeRichTextValue, VE_RICH_TEXT_VALUE_PATH } from "../../shared/protocol";
import {
  type DraftField,
  DOCUMENT_NOT_UPDATABLE,
  draftFieldEndpoint,
  FIELD_NOT_EDITABLE,
} from "./draftField";

import { readEditedField } from "../../shared/fieldEdit";
import { allowedFormatsOf } from "../../shared/richText/formats";
import { missingRowOf, shownRichTextOf } from "./editedField";
import { formatsOfField } from "./richTextFormats";

const NOTHING_TO_EDIT: VeRichTextValue = { formats: null, value: null };

const isRowNotSavedYet = async (
  { heldRowBefore, readStored, schema, shown }: DraftField,
  key: string
): Promise<boolean> => {
  if (!missingRowOf(shown, schema, key)) return false;
  const missing = missingRowOf(await readStored(), schema, key);
  return missing !== null && !(await heldRowBefore(missing));
};

export const richTextValueEndpoint = draftFieldEndpoint({
  answer: async (field, asked, req, timings) => {
    const { document, schema, shown } = field;
    if (!(await document.mayUpdate(req))) return DOCUMENT_NOT_UPDATABLE;
    const shownRichText = await timings.measure("state", () =>
      shownRichTextOf(shown, schema, asked.key)
    );
    if (!shownRichText) {
      return (await timings.measure("stored", () => isRowNotSavedYet(field, asked.key)))
        ? NOTHING_TO_EDIT
        : FIELD_NOT_EDITABLE;
    }
    const ofEditor = await timings.measure("formats", () =>
      formatsOfField(req.payload, document, shownRichText.steps)
    );
    return {
      formats: allowedFormatsOf(ofEditor, shownRichText.value),
      value: shownRichText.value,
    };
  },
  path: VE_RICH_TEXT_VALUE_PATH,
  readAsked: readEditedField,
  refusedAnswer: NOTHING_TO_EDIT,
});
