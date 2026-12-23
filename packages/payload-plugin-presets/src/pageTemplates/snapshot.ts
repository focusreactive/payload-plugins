import { cleanPresetData } from "../components/utils";
import type { CapturedField, LocalizedRows, PageTemplateContent } from "./types";

type Row = Record<string, unknown>;

const ROW_ID_KEYS = new Set(["id"]);

const BLOCK_TYPE_KEY = "blockType";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const withoutIds = (row: Row): Row => cleanPresetData(row, ROW_ID_KEYS) as Row;

const rowsOf = (value: unknown): Row[] | undefined =>
  Array.isArray(value) ? value.filter(isRecord).map(withoutIds) : undefined;

const valueAt = (value: unknown, segments: readonly string[]): unknown =>
  segments.reduce<unknown>(
    (current, segment) => (isRecord(current) ? current[segment] : undefined),
    value
  );

const rowsPerLocale = (
  localized: unknown,
  rowsOfLocale: (value: unknown) => Row[] | undefined
): LocalizedRows | undefined => {
  if (!isRecord(localized)) return undefined;
  const entries = Object.entries(localized).flatMap(([locale, value]) => {
    const rows = rowsOfLocale(value);
    return rows ? [[locale, rows] as const] : [];
  });
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
};

const snapshotOfField = (
  document: Record<string, unknown>,
  { path, localizedAt }: CapturedField
): unknown[] | LocalizedRows | undefined => {
  const segments = path.split(".");
  if (localizedAt === null) return rowsOf(valueAt(document, segments));
  const localized = valueAt(document, segments.slice(0, localizedAt + 1));
  const rest = segments.slice(localizedAt + 1);
  return rowsPerLocale(localized, (value) => rowsOf(valueAt(value, rest)));
};

const contentOf = (
  captured: readonly CapturedField[],
  valueOf: (field: CapturedField) => unknown[] | LocalizedRows | undefined
): PageTemplateContent =>
  Object.fromEntries(
    captured.flatMap((field) => {
      const value = valueOf(field);
      return value ? [[field.path, value] as const] : [];
    })
  );

export const snapshotOf = (
  document: Record<string, unknown>,
  captured: readonly CapturedField[]
): PageTemplateContent => contentOf(captured, (field) => snapshotOfField(document, field));

export const sanitizeContent = (
  raw: unknown,
  captured: readonly CapturedField[]
): PageTemplateContent => {
  if (!isRecord(raw)) return {};
  return contentOf(captured, ({ path, localizedAt }) =>
    localizedAt === null ? rowsOf(raw[path]) : rowsPerLocale(raw[path], rowsOf)
  );
};

const storedRowsOf = (
  stored: unknown,
  localized: boolean,
  locale: string | undefined,
  defaultLocale: string | undefined
): unknown => {
  if (!localized) return stored;
  if (!isRecord(stored)) return undefined;
  const own = locale === undefined ? undefined : stored[locale];
  if (Array.isArray(own)) return own;
  return defaultLocale === undefined ? undefined : stored[defaultLocale];
};

const isAllowedRow = (row: unknown, blockSlugs: readonly string[]): row is Row =>
  isRecord(row) &&
  typeof row[BLOCK_TYPE_KEY] === "string" &&
  blockSlugs.includes(row[BLOCK_TYPE_KEY]);

export const valuesForLocale = (
  content: PageTemplateContent,
  captured: readonly CapturedField[],
  locale: string | undefined,
  defaultLocale: string | undefined
): { rows: Record<string, Row[]>; skipped: number } => {
  let skipped = 0;
  const rows: Record<string, Row[]> = {};
  for (const { path, localizedAt, blockSlugs } of captured) {
    const stored = storedRowsOf(content[path], localizedAt !== null, locale, defaultLocale);
    if (!Array.isArray(stored)) continue;
    const allowed = stored.filter((row): row is Row => isAllowedRow(row, blockSlugs));
    skipped += stored.length - allowed.length;
    rows[path] = allowed.map(withoutIds);
  }
  return { rows, skipped };
};

export const setAtPath = (
  target: Record<string, unknown>,
  path: string,
  value: unknown
): Record<string, unknown> => {
  const [head, ...rest] = path.split(".");
  if (rest.length === 0) return { ...target, [head]: value };
  const nested = isRecord(target[head]) ? target[head] : {};
  return { ...target, [head]: setAtPath(nested, rest.join("."), value) };
};
