import type { VeEditorState } from "../../shared/protocol";

import { richTextValueAt, type EditableSchema } from "../../shared/editableSchema/editableSchema";
import { withBlockFieldsOf } from "../../shared/richText/blockNodes";
import { withSavedNodeFieldsOf } from "../../shared/richText/savedNodeFields";

export type UnsavedPlacement = {
  fieldKey: string;
  locale: string | undefined;
  state: VeEditorState;
};

export const placeUnsavedState = (
  storedDocument: unknown,
  schema: EditableSchema,
  { fieldKey, locale, state }: UnsavedPlacement
): boolean => {
  const field = richTextValueAt(schema, storedDocument, fieldKey, locale);
  if (!field) return false;
  const stored = field.holder[field.property];
  field.holder[field.property] = withSavedNodeFieldsOf(withBlockFieldsOf(state, stored), stored);
  return true;
};
