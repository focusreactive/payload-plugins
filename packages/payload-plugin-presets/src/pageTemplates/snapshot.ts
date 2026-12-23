import { cleanPresetData } from "../components/utils";
import type { CapturedField, LocalizedRows, PageTemplateContent, Row } from "./types";

type CapturedValue = Row[] | LocalizedRows | undefined;

const ROW_ID_KEYS = new Set(["id"]);

const BLOCK_TYPE_KEY = "blockType";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const ownValueOf = (value: unknown, key: string | undefined): unknown =>
  key !== undefined && isRecord(value) && Object.hasOwn(value, key) ? value[key] : undefined;

const withoutIds = (row: Row): Row => cleanPresetData(row, ROW_ID_KEYS) as Row;

const rowsOf = (value: unknown): Row[] | undefined =>
  Array.isArray(value) ? value.filter(isRecord).map(withoutIds) : undefined;

export const valueAt = (value: unknown, segments: readonly string[]): unknown =>
  segments.reduce<unknown>((current, segment) => ownValueOf(current, segment), value);

const rowsPerLocale = (
  localized: unknown,
  locales: readonly string[],
  rowsOfLocale: (value: unknown) => Row[] | undefined
): LocalizedRows | undefined => {
  const entries = locales.flatMap((locale) => {
    const rows = rowsOfLocale(ownValueOf(localized, locale));
    return rows ? [[locale, rows] as const] : [];
  });
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
};

const snapshotOfField = (
  document: Record<string, unknown>,
  { path, localizedAt }: CapturedField,
  localeCodes: readonly string[] | undefined
): CapturedValue => {
  const segments = path.split(".");
  if (localizedAt === null) return rowsOf(valueAt(document, segments));
  if (!localeCodes) return undefined;
  const localized = valueAt(document, segments.slice(0, localizedAt + 1));
  const rest = segments.slice(localizedAt + 1);
  return rowsPerLocale(localized, localeCodes, (value) => rowsOf(valueAt(value, rest)));
};

const contentOf = (
  captured: readonly CapturedField[],
  valueOf: (field: CapturedField) => CapturedValue
): PageTemplateContent =>
  Object.fromEntries(
    captured.flatMap((field) => {
      const value = valueOf(field);
      return value ? [[field.path, value] as const] : [];
    })
  );

export const snapshotOf = (
  document: Record<string, unknown>,
  captured: readonly CapturedField[],
  localeCodes: readonly string[] | undefined
): PageTemplateContent =>
  contentOf(captured, (field) => snapshotOfField(document, field, localeCodes));

export const sanitizeContent = (
  raw: unknown,
  captured: readonly CapturedField[],
  localeCodes: readonly string[] | undefined
): PageTemplateContent => {
  if (!isRecord(raw)) return {};
  return contentOf(captured, ({ path, localizedAt }) => {
    const stored = ownValueOf(raw, path);
    if (localizedAt === null) return rowsOf(stored);
    return localeCodes ? rowsPerLocale(stored, localeCodes, rowsOf) : undefined;
  });
};

const storedRowsOf = (
  stored: unknown,
  localized: boolean,
  locale: string | undefined,
  defaultLocale: string | undefined
): unknown => {
  if (!localized) return stored;
  const own = ownValueOf(stored, locale);
  return Array.isArray(own) ? own : ownValueOf(stored, defaultLocale);
};

const isAllowedRow = (row: unknown, blockSlugs: readonly string[]): row is Row => {
  const blockType = ownValueOf(row, BLOCK_TYPE_KEY);
  return typeof blockType === "string" && blockSlugs.includes(blockType);
};

export const valuesForLocale = (
  content: PageTemplateContent,
  captured: readonly CapturedField[],
  locale: string | undefined,
  defaultLocale: string | undefined
): { rows: Record<string, Row[]>; skipped: number } => {
  let skipped = 0;
  const rows: Record<string, Row[]> = {};
  for (const { path, localizedAt, blockSlugs } of captured) {
    const stored = storedRowsOf(
      ownValueOf(content, path),
      localizedAt !== null,
      locale,
      defaultLocale
    );
    if (!Array.isArray(stored)) continue;
    const allowed = stored.filter((row): row is Row => isAllowedRow(row, blockSlugs));
    skipped += stored.length - allowed.length;
    rows[path] = allowed.map(withoutIds);
  }
  return { rows, skipped };
};

const setAtSegments = (
  target: Record<string, unknown>,
  segments: readonly string[],
  index: number,
  value: unknown
): Record<string, unknown> => {
  const segment = segments[index];
  if (segment === undefined) return target;
  if (index === segments.length - 1) return { ...target, [segment]: value };
  const nested = ownValueOf(target, segment);
  return {
    ...target,
    [segment]: setAtSegments(isRecord(nested) ? nested : {}, segments, index + 1, value),
  };
};

export const setAtPath = (
  target: Record<string, unknown>,
  path: string,
  value: unknown
): Record<string, unknown> => setAtSegments(target, path.split("."), 0, value);
