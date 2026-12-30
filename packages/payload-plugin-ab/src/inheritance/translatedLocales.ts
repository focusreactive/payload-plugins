import { type FlattenedField, isolateObjectProperty, type PayloadRequest } from "payload";

import { blockOf, isDoc, isLocalized, isStored, shapeValue } from "./fieldValue";

type Doc = Record<string, unknown>;

const isEmpty = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === "" ||
  (Array.isArray(value) && value.length === 0);

interface Place {
  req: PayloadRequest;
  data: Doc;
  blockData?: Doc;
  path: (number | string)[];
  isInLocale: boolean;
  /** Whether the rows of arrays and blocks are checked too. */
  rows: boolean;
}

type Validate = (value: unknown, options: object) => unknown;

const refusesEmpty = async (
  field: FlattenedField,
  value: unknown,
  siblingData: Doc,
  place: Place
) => {
  const { req, data, blockData, path } = place;
  const validate = "validate" in field && (field.validate as Validate | undefined);
  if (!validate || ("defaultValue" in field && field.defaultValue !== undefined)) return false;
  const options = { ...field, id: data.id, data, siblingData, blockData, path, req };
  try {
    return (
      (await validate(value, {
        ...options,
        event: "submit",
        operation: "update",
        overrideAccess: true,
        preferences: { fields: {} },
      })) !== true
    );
  } catch {
    return true;
  }
};

const lacksTranslation = async (
  fields: readonly FlattenedField[],
  siblingData: Doc,
  place: Place
): Promise<boolean> => {
  const { req, data, blockData } = place;
  const { payload, user } = req;
  for (const field of fields) {
    const path = [...place.path, field.name];
    const value = siblingData[field.name];
    const isInLocale = place.isInLocale || isLocalized(field, payload);
    const isShown = field.admin?.condition?.(data, siblingData, {
      blockData: blockData ?? {},
      operation: "update",
      path,
      user,
    });
    if (!isStored(field) || isShown === false) continue;
    if (
      isInLocale &&
      isEmpty(value) &&
      (await refusesEmpty(field, value, siblingData, { ...place, path }))
    ) {
      return true;
    }
    const within = (inner: readonly FlattenedField[], doc: unknown, more: Partial<Place> = {}) =>
      lacksTranslation(inner, isDoc(doc) ? doc : {}, { ...place, path, isInLocale, ...more });
    if (field.type === "group" || field.type === "tab") {
      if (await within(field.flattenedFields, value)) return true;
    } else if (
      place.rows &&
      (field.type === "array" || field.type === "blocks") &&
      Array.isArray(value)
    ) {
      for (const [index, row] of (value as Doc[]).entries()) {
        const more = { path: [...path, index], ...(field.type === "blocks" && { blockData: row }) };
        const inner =
          field.type === "array"
            ? field.flattenedFields
            : blockOf(field, row, payload)?.flattenedFields;
        if (await within(inner ?? [], row, more)) return true;
      }
    }
  }
  return false;
};

const inLocaleOf = (req: PayloadRequest, locale: string) => {
  const inLocale = isolateObjectProperty(req, "locale");
  inLocale.locale = locale as typeof req.locale;
  return inLocale;
};

const isCompleteIn =
  (rows: boolean) =>
  async (
    locale: string,
    fields: readonly FlattenedField[],
    docInAllLocales: Doc,
    req: PayloadRequest
  ): Promise<boolean> => {
    const shape = { payload: req.payload, locale, rowId: (id: unknown) => id };
    const inLocale = fields
      .filter(isStored)
      .map((field) => [field.name, shapeValue(field, docInAllLocales[field.name], shape)]);
    const data = { ...docInAllLocales, ...Object.fromEntries(inLocale) };
    const place = { req: inLocaleOf(req, locale), data, path: [], isInLocale: false, rows };
    return !(await lacksTranslation(fields, data, place));
  };

/** Payload validates a published document in one locale at a time, so a write in a locale the document is not translated to is refused for fields nobody has filled in. */
export const isTranslatedTo = isCompleteIn(true);

/** Like `isTranslatedTo`, without the rows of arrays and blocks, which a database stores apart from the document. */
export const isTranslatedOutsideRows = isCompleteIn(false);

/** Whether a value read in the locale of the request passes validation there without anyone filling in more. */
export const isValueTranslated = async (
  field: FlattenedField,
  value: unknown,
  data: Doc,
  req: PayloadRequest
): Promise<boolean> =>
  !(await lacksTranslation(
    [field],
    { [field.name]: value },
    { req, data, path: [], isInLocale: false, rows: true }
  ));
