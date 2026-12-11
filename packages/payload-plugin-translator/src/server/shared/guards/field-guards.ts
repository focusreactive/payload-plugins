import type { RichTextField, TextareaField, TextField } from "payload";

import { isTranslatableFieldType } from "../../../core/domain/content-projection/translatableLeaf.js";

/** Translatable field types that contain text content */
type TranslatableField = RichTextField | TextareaField | TextField;

/**
 * Type guard: Checks if a field contains translatable text content (text, textarea, richText).
 * Narrows a `{ type: string }`-shaped field to the concrete Payload {@link TranslatableField}
 * union.
 */
export function isTranslatableField<F extends { type: string }>(
  field: F
): field is F & TranslatableField {
  return isTranslatableFieldType(field);
}
