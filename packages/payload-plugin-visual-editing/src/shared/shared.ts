import type { DocKind } from "./protocol.js";

import { FIELD_PATH_SEPARATOR, isRowIndex, pathOf } from "./fieldKey.js";
import { isPlainObject } from "./plainObject.js";
import { isVeDocument, veDocumentOf } from "./veDocument.js";

export const META_KEY = "_meta";

export type VeIdentity = {
  path: string;
  collectionSlug: string;
  kind: DocKind;
  docId?: string;
  key?: string;
  locale?: string;
  multiline?: true;
  valueId?: string;
};

export type MetaInfo = VeIdentity & { terminal?: true };

export const isMetaInfo = (value: unknown): value is MetaInfo => {
  if (!isPlainObject(value)) return false;
  return typeof value.path === "string" && typeof value.collectionSlug === "string";
};

export const spreadVeIdentity = (id: VeIdentity) => ({
  path: id.path,
  ...veDocumentOf(id),
});

export const veIdentityOf = (id: VeIdentity): VeIdentity => ({
  ...spreadVeIdentity(id),
  ...(id.key !== undefined && { key: id.key }),
  ...(id.locale !== undefined && { locale: id.locale }),
});

export const fieldReferenceOf = (id: VeIdentity): MetaInfo => ({
  ...veIdentityOf(id),
  terminal: true,
});

const optionalString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const DOC_KINDS: readonly DocKind[] = ["collection", "global"];

const ABSENT = 0;

const MULTILINE = 1;

type Absent = typeof ABSENT;

type IdentitySlots = [
  kind: number,
  collectionSlug: string,
  docId: string | Absent,
  path: string,
  rowIdsOrKey?: readonly string[] | string | Absent,
  locale?: string | Absent,
  multiline?: typeof MULTILINE | Absent,
  valueId?: string | Absent,
  leadingWhitespace?: number | Absent,
];

export type StegaPayload = IdentitySlots | [...IdentitySlots, negatedValueLength: number];

export type MarkedValue = { leadingWhitespace: number; length?: number };

const segmentsOf = (path: string): string[] => path.split(FIELD_PATH_SEPARATOR);

const keyOfRowIds = (path: string, rowIds: readonly string[]): string => {
  const unplaced = [...rowIds];
  return pathOf(
    segmentsOf(path).map((segment) =>
      isRowIndex(segment) ? (unplaced.shift() ?? segment) : segment
    )
  );
};

const rowIdsOf = (path: string, key: string): string[] | null => {
  const pathSegments = segmentsOf(path);
  const keySegments = segmentsOf(key);
  if (keySegments.length !== pathSegments.length) return null;
  const rowIds = keySegments.filter((_segment, index) => isRowIndex(pathSegments[index] ?? ""));
  return keyOfRowIds(path, rowIds) === key ? rowIds : null;
};

const withoutAbsentTail = (slots: IdentitySlots): IdentitySlots => {
  const last = slots.at(-1);
  return last === ABSENT || last === undefined
    ? withoutAbsentTail(slots.slice(0, -1) as IdentitySlots)
    : slots;
};

const NO_MARKED_VALUE: MarkedValue = { leadingWhitespace: 0 };

export const toStegaPayload = (
  { collectionSlug, docId, key, kind, locale, multiline, path, valueId }: VeIdentity,
  { leadingWhitespace, length }: MarkedValue = NO_MARKED_VALUE
): StegaPayload => {
  const slots = withoutAbsentTail([
    DOC_KINDS.indexOf(kind),
    collectionSlug,
    docId ?? ABSENT,
    path,
    key === undefined ? ABSENT : (rowIdsOf(path, key) ?? key),
    locale ?? ABSENT,
    multiline ? MULTILINE : ABSENT,
    valueId ?? ABSENT,
    leadingWhitespace,
  ]);
  return length !== undefined && length > 0 ? [...slots, -length] : slots;
};

const isNegatedValueLength = (slot: unknown): slot is number =>
  typeof slot === "number" && Number.isInteger(slot) && slot < 0;

const identitySlotsOf = (payload: readonly unknown[]): readonly unknown[] =>
  isNegatedValueLength(payload.at(-1)) ? payload.slice(0, -1) : payload;

export const valueLengthOfPayload = (payload: unknown): number | null => {
  const last: unknown = Array.isArray(payload) ? payload.at(-1) : undefined;
  return isNegatedValueLength(last) ? -last : null;
};

const LEADING_WHITESPACE_OF_PAYLOAD = 8;

export const leadingWhitespaceOfPayload = (payload: unknown): number => {
  const leading: unknown = Array.isArray(payload)
    ? identitySlotsOf(payload)[LEADING_WHITESPACE_OF_PAYLOAD]
    : 0;
  return typeof leading === "number" && Number.isInteger(leading) && leading > 0 ? leading : 0;
};

const keyOfPayload = (path: string, rowIdsOrKey: unknown): string | undefined => {
  if (!Array.isArray(rowIdsOrKey)) return optionalString(rowIdsOrKey);
  return rowIdsOrKey.every((rowId) => typeof rowId === "string")
    ? keyOfRowIds(path, rowIdsOrKey)
    : undefined;
};

const identityOfPayload = ([
  kindCode,
  collectionSlug,
  docId,
  path,
  rowIdsOrKey,
  locale,
  multiline,
  valueId,
]: readonly unknown[]): unknown => ({
  collectionSlug,
  docId: optionalString(docId),
  key: typeof path === "string" ? keyOfPayload(path, rowIdsOrKey) : undefined,
  kind: typeof kindCode === "number" ? DOC_KINDS[kindCode] : undefined,
  locale,
  multiline: multiline === MULTILINE,
  path,
  valueId,
});

export const fromStegaPayload = (payload: unknown): VeIdentity | null => {
  const decoded = Array.isArray(payload) ? identityOfPayload(identitySlotsOf(payload)) : payload;
  if (!isPlainObject(decoded) || typeof decoded.path !== "string" || !isVeDocument(decoded)) {
    return null;
  }
  const identity = veIdentityOf({
    ...veDocumentOf(decoded),
    key: optionalString(decoded.key),
    locale: optionalString(decoded.locale),
    path: decoded.path,
  });
  const valueId = optionalString(decoded.valueId);
  return {
    ...identity,
    ...(decoded.multiline === true && { multiline: true }),
    ...(valueId !== undefined && { valueId }),
  };
};
