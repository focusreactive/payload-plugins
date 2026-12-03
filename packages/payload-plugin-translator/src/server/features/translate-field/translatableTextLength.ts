import type { FieldContent } from "../../../core/domain/content-projection/translatableFields.js";

export function translatableTextLength(content: readonly FieldContent[]): number {
  let characters = 0;
  for (const field of content) {
    characters += field.ownText.length;
    for (const piece of field.crossedIn) characters += piece.text.length;
  }
  return characters;
}
