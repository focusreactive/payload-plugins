import type { LabelI18n } from "./LabelI18n.shapes.js";

function rawText(label: unknown, i18n: LabelI18n): unknown {
  if (typeof label === "string") return label;
  if (typeof label === "function") return label({ i18n, t: i18n.t });
  if (typeof label !== "object" || label === null) return null;
  return Reflect.get(label, i18n.language) ?? Reflect.get(label, i18n.fallbackLanguage);
}

export function labelText(label: unknown, i18n: LabelI18n): string | null {
  const text = rawText(label, i18n);
  return typeof text === "string" && text !== "" ? text : null;
}
