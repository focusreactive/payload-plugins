import type { EditorLanguage, LabelledField } from "./FieldLabel.shapes.js";

export function fieldLabelOf({ name, label }: LabelledField, i18n: EditorLanguage): string {
  if (typeof label === "string") return label || name;
  if (!label) return name;
  return label[i18n.language] || label[i18n.fallbackLanguage] || name;
}
