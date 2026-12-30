import type { FlattenedField, Payload } from "payload";

import { blockOf, isDoc, isLocalized, isStored } from "./fieldValue";

type Doc = Record<string, unknown>;

const isEmpty = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === "" ||
  (Array.isArray(value) && value.length === 0);

const lacksRequiredValue = (
  fields: readonly FlattenedField[],
  doc: Doc,
  place: { payload: Payload; locale: string; ignored: readonly string[]; prefix: string },
  parentIsLocalized = false
): boolean =>
  fields.some((field) => {
    const { payload, locale, ignored, prefix } = place;
    const path = `${prefix}${field.name}`;
    // Whether a conditional field takes part in validation is known only to Payload.
    if (ignored.includes(path) || !isStored(field) || field.admin?.condition) return false;
    const isByLocale = !parentIsLocalized && isLocalized(field, payload);
    const stored = doc[field.name];
    const value = isByLocale ? (isDoc(stored) ? stored[locale] : undefined) : stored;
    const isInLocale = parentIsLocalized || isByLocale;
    const isRequired =
      "required" in field && field.required && !("defaultValue" in field && field.defaultValue);
    if (isInLocale && isRequired && isEmpty(value)) return true;
    const within = (inner: readonly FlattenedField[], row: unknown) =>
      isDoc(row) && lacksRequiredValue(inner, row, { ...place, prefix: `${path}.` }, isInLocale);
    if (field.type === "group" || field.type === "tab") {
      return within(field.flattenedFields, value ?? {});
    }
    if (!Array.isArray(value)) return false;
    if (field.type === "array") return value.some((row) => within(field.flattenedFields, row));
    return (
      field.type === "blocks" &&
      value.some((row) => within(blockOf(field, row as Doc, payload)?.flattenedFields ?? [], row))
    );
  });

/** Payload validates a published document in one locale at a time, so a write in a locale the document is not translated to is refused for fields nobody has filled in. */
export const isTranslatedTo = (
  locale: string,
  fields: readonly FlattenedField[],
  docInAllLocales: Doc,
  { payload, ignored }: { payload: Payload; ignored: readonly string[] }
) => !lacksRequiredValue(fields, docInAllLocales, { payload, locale, ignored, prefix: "" });
