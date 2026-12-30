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
  /** Whether fields that are the same in every locale are checked too. */
  shared?: boolean;
}

type Validate = (value: unknown, options: object) => unknown;

const defaultOf = (field: FlattenedField, req: PayloadRequest): unknown => {
  const { defaultValue } = field as { defaultValue?: unknown };
  return typeof defaultValue === "function"
    ? defaultValue({ locale: req.locale, req, user: req.user })
    : defaultValue;
};

const refusesEmpty = async (
  field: FlattenedField,
  value: unknown,
  siblingData: Doc,
  place: Place
) => {
  const { req, data, blockData, path } = place;
  const validate = "validate" in field && (field.validate as Validate | undefined);
  if (!validate) return false;
  const options = { ...field, id: data.id, data, siblingData, blockData, path, req };
  try {
    const filled = value === undefined ? await defaultOf(field, req) : value;
    return (
      (await validate(filled, {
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
      (isInLocale || place.shared) &&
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

/** The project's own `validate` and `condition` run here on values nobody sends, so what they cannot handle must not end the save: Payload rolls back a transaction on any error, but not one that is still a promise. */
const requestForChecks = ({
  req,
  locale = req.locale,
}: {
  req: PayloadRequest;
  locale?: string | null;
}) => {
  const own = isolateObjectProperty(req, ["locale", "transactionID"]);
  own.locale = locale as typeof req.locale;
  own.transactionID = Promise.resolve(req.transactionID) as typeof req.transactionID;
  return own;
};

const isComplete = async (...args: Parameters<typeof lacksTranslation>) => {
  try {
    return !(await lacksTranslation(...args));
  } catch {
    return false;
  }
};

const isCompleteIn =
  (checks: Pick<Place, "rows" | "shared">) =>
  async (
    locale: string,
    fields: readonly FlattenedField[],
    docInAllLocales: Doc,
    req: PayloadRequest
  ): Promise<boolean> => {
    const shape = { payload: req.payload, locale, rowId: (id: unknown) => id, keepUnset: true };
    const inLocale = fields
      .filter(isStored)
      .map((field) => [field.name, shapeValue(field, docInAllLocales[field.name], shape)]);
    const data = { ...docInAllLocales, ...Object.fromEntries(inLocale) };
    const checked = requestForChecks({ req, locale });
    return await isComplete(fields, data, {
      req: checked,
      data,
      path: [],
      isInLocale: false,
      ...checks,
    });
  };

/** Payload validates a published document in one locale at a time, so a write in a locale the document is not translated to is refused for fields nobody has filled in. */
export const isTranslatedTo = isCompleteIn({ rows: true });

/** Like `isTranslatedTo`, for a save that must not fail over a field that became required later. */
export const canBeSavedIn = isCompleteIn({ rows: true, shared: true });

/** Like `isTranslatedTo`, without the rows of arrays and blocks, which a database stores apart from the document. */
export const isTranslatedOutsideRows = isCompleteIn({ rows: false });

/** Whether a value read in the locale of the request passes validation there without anyone filling in more. */
export const isValueTranslated = async (
  field: FlattenedField,
  value: unknown,
  data: Doc,
  req: PayloadRequest
): Promise<boolean> =>
  await isComplete(
    [field],
    { [field.name]: value },
    { req: requestForChecks({ req }), data, path: [], isInLocale: false, rows: true }
  );
