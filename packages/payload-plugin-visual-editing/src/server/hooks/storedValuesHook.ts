import type {
  Block,
  BlocksField,
  Field,
  FieldAffectingData,
  FieldHook,
  FieldHookArgs,
  FlattenedField,
  Payload,
  PayloadRequest,
} from "payload";

import { APIError, flattenAllFields } from "payload";
import {
  fieldAffectsData,
  fieldIsVirtual,
  fieldShouldBeLocalized,
  tabHasName,
} from "payload/shared";

import type { PlainObject } from "../../shared/plainObject.js";
import type { VeDocument } from "../../shared/protocol.js";

import { FIELD_PATH_SEPARATOR } from "../../shared/fieldKey.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { rowWithId } from "../../shared/rowWithId.js";
import { isSameValue } from "../../shared/sameValue.js";
import { collectionDocumentOf, documentAddressOf } from "../../shared/veDocument.js";
import { localeOf } from "../localeCodesKeyingValues.js";

type FieldEditSave = { address: string; key: string; sent: unknown };

type StoredField = FieldAffectingData | FlattenedField;

type Versions = { previous: unknown; sent: unknown; stored: unknown; value: unknown };

const FIELD_EDIT_CONTEXT_KEY = "visualEditingFieldEdit";
const PATH_NOT_STORED = 422;

class RowNotStored extends APIError {
  // Payload answers "An unknown error occurred." for an error with an empty name, and a minified build leaves APIError's class anonymous.
  override name = "RowNotStored";

  constructor() {
    super("The edited row is not in the stored document.", PATH_NOT_STORED);
  }
}

const issuedSaves = new WeakSet<object>();

export const fieldEditContextOf = (document: VeDocument, key: string, sent: unknown) => {
  const save = { address: documentAddressOf(document), key, sent: structuredClone(sent) };
  issuedSaves.add(save);
  return { [FIELD_EDIT_CONTEXT_KEY]: save };
};

const saveOf = (req: PayloadRequest): FieldEditSave | null => {
  const save: unknown = req.context[FIELD_EDIT_CONTEXT_KEY];
  return isPlainObject(save) && issuedSaves.has(save) ? (save as FieldEditSave) : null;
};

const addressOf = ({ collection, global, originalDoc }: FieldHookArgs): string =>
  documentAddressOf(
    global
      ? { collectionSlug: global.slug, kind: "global" }
      : collectionDocumentOf(collection?.slug ?? "", originalDoc?.id)
  );

const blockOf = (
  payload: Payload,
  field: Pick<BlocksField, "blockReferences" | "blocks">,
  blockType: unknown
): Block | undefined => {
  if (typeof blockType !== "string") return undefined;
  return (
    payload.blocks[blockType] ??
    (field.blockReferences ?? field.blocks).find(
      (block): block is Block => typeof block !== "string" && block.slug === blockType
    )
  );
};

const holderInLocale = (
  req: PayloadRequest,
  holder: unknown,
  fields: Field[],
  parentIsLocalized: boolean
): unknown => {
  if (!isPlainObject(holder)) return holder;
  const inLocale = flattenAllFields({ cache: true, fields })
    .filter(({ name }) => Object.hasOwn(holder, name))
    .map((field) => [field.name, valueInLocale(req, holder[field.name], field, parentIsLocalized)]);
  return { ...holder, ...Object.fromEntries(inLocale) };
};

const inLocaleOf = (req: PayloadRequest, stored: unknown): unknown => {
  const locale = localeOf(req);
  return isPlainObject(stored) && locale ? stored[locale] : undefined;
};

const valueInLocale = (
  req: PayloadRequest,
  stored: unknown,
  field: StoredField,
  parentIsLocalized: boolean
): unknown => {
  const isKeyedByLocale =
    Boolean(req.payload.config.localization) &&
    fieldShouldBeLocalized({ field, parentIsLocalized });
  const value = isKeyedByLocale ? inLocaleOf(req, stored) : stored;
  const isLocalized = parentIsLocalized || Boolean("localized" in field && field.localized);
  if (field.type === "group" || field.type === "tab") {
    return holderInLocale(req, value, field.fields, isLocalized);
  }
  if (field.type === "array") {
    return Array.isArray(value)
      ? value.map((row) => holderInLocale(req, row, field.fields, isLocalized))
      : value;
  }
  if (field.type === "blocks") {
    return Array.isArray(value)
      ? value.map((row) => {
          const block = isPlainObject(row) ? blockOf(req.payload, field, row.blockType) : undefined;
          return block ? holderInLocale(req, row, block.fields, isLocalized) : row;
        })
      : value;
  }
  return value;
};

const isCarriedOver = ({ previous, sent, stored, value }: Versions): boolean =>
  isSameValue(value, previous) ||
  isSameValue(value, sent) ||
  (previous === undefined && stored !== undefined);

const versionsAt = (versions: Versions, at: (holder: unknown) => unknown): Versions => ({
  previous: at(versions.previous),
  sent: at(versions.sent),
  stored: at(versions.stored),
  value: at(versions.value),
});

const fieldOf = (holder: unknown, name: string): unknown =>
  isPlainObject(holder) ? holder[name] : undefined;

const keysOf = (holder: unknown): string[] => (isPlainObject(holder) ? Object.keys(holder) : []);

const idOfRow = (row: unknown): string => String(isPlainObject(row) ? row.id : undefined);

const holderOf = (
  versions: Versions,
  keep: (atField: Versions, name: string) => unknown
): PlainObject => {
  const names = new Set([...keysOf(versions.stored), ...keysOf(versions.value)]);
  const kept = [...names].map((name) => [
    name,
    keep(
      versionsAt(versions, (holder) => fieldOf(holder, name)),
      name
    ),
  ]);
  return Object.fromEntries(kept.filter(([, value]) => value !== undefined));
};

const rowsOf = (
  versions: Versions,
  keep: (atRow: Versions, rowId: string) => unknown
): unknown[] => {
  const stored = versions.stored as unknown[];
  const isNew = (row: unknown) =>
    !rowWithId(stored, idOfRow(row)) && !rowWithId(versions.previous, idOfRow(row));
  const added = Array.isArray(versions.value) ? versions.value.filter(isNew) : [];
  const kept = stored.map((row) =>
    keep(
      versionsAt(versions, (rows) => rowWithId(rows, idOfRow(row))),
      idOfRow(row)
    )
  );
  return [...kept, ...added];
};

const keptOf = (versions: Versions): unknown => {
  if (isCarriedOver(versions)) return versions.stored;
  if (Array.isArray(versions.value) && Array.isArray(versions.stored)) {
    return rowsOf(versions, keptOf);
  }
  if (isPlainObject(versions.value) && isPlainObject(versions.stored)) {
    return holderOf(versions, keptOf);
  }
  return versions.value;
};

const editedOf = (versions: Versions, segments: string[]): unknown => {
  const [segment, ...rest] = segments;
  if (segment === undefined) {
    return isSameValue(versions.value, versions.previous) ? versions.stored : versions.value;
  }
  if (!Array.isArray(versions.stored)) {
    return holderOf(versions, (atField, name) =>
      name === segment ? editedOf(atField, rest) : keptOf(atField)
    );
  }
  if (!rowWithId(versions.stored, segment)) {
    throw new RowNotStored();
  }
  return rowsOf(versions, (atRow, rowId) =>
    rowId === segment ? editedOf(atRow, rest) : keptOf(atRow)
  );
};

const keepStoredValue: FieldHook = (args) => {
  const { field, previousValue, req, siblingData, siblingDocWithLocales, value } = args;
  const save = saveOf(req);
  const { name } = field;
  if (!save || !name || save.address !== addressOf(args)) return undefined;
  const stored = valueInLocale(req, siblingDocWithLocales?.[name], field, false);
  const [topLevelName, ...segments] = save.key.split(FIELD_PATH_SEPARATOR);
  const versions = { previous: previousValue, stored, value };
  const kept =
    name === topLevelName
      ? editedOf({ ...versions, sent: save.sent }, segments)
      : keptOf({ ...versions, sent: undefined });
  // Payload assigns a returned value after an await, over what a hook of a sibling field wrote meanwhile.
  if (kept === undefined) Reflect.deleteProperty(siblingData, name);
  else siblingData[name] = kept;
  return undefined;
};

const withKeepStoredValue = <Hooked extends { hooks?: { beforeChange?: FieldHook[] } }>(
  field: Hooked
): Hooked => ({
  ...field,
  hooks: { ...field.hooks, beforeChange: [keepStoredValue, ...(field.hooks?.beforeChange ?? [])] },
});

// Payload fills every value a save leaves out from the document as afterRead hooks returned it.
export const withStoredValuesKept = (fields: Field[]): Field[] =>
  fields.map((field) => {
    if (field.type === "tabs") {
      return {
        ...field,
        tabs: field.tabs.map((tab) =>
          tabHasName(tab)
            ? withKeepStoredValue(tab)
            : { ...tab, fields: withStoredValuesKept(tab.fields) }
        ),
      };
    }
    if (fieldAffectsData(field)) {
      return fieldIsVirtual(field) || field.type === "join" ? field : withKeepStoredValue(field);
    }
    return "fields" in field ? { ...field, fields: withStoredValuesKept(field.fields) } : field;
  });
