import type { Field, PayloadRequest } from "payload";
import { isRecord } from "../../borders.js";
import type { DocId } from "../../borders.js";
import { embeddedBlocksOf } from "../../schema/introspectFields.js";
import { blockTypesOf, fieldRule, isNamed, layoutFields } from "./entities.js";
import type { AccessOperation, BlocksBySlug } from "./entities.js";

type Values = Record<string, unknown>;

export interface FieldCheck {
  operation: Exclude<AccessOperation, "read">;
  req: PayloadRequest;
  id?: DocId;
  data: Values;
  /** The stored document, with every field. */
  stored?: Values;
  blocksBySlug: BlocksBySlug;
}

interface Place {
  sent: Values;
  stored: Values | undefined;
  path: string;
  blockData?: Values;
  /** Inside a row of an array, a block or a rich text block. */
  inRow: boolean;
}

const isEmpty = (value: unknown): boolean =>
  value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length);

const isScalarId = (value: unknown): value is string | number =>
  typeof value === "string" || typeof value === "number";

/** The same stored value. An id may arrive as text, and an empty field in several forms. */
function same(left: unknown, right: unknown): boolean {
  if (isEmpty(left) || isEmpty(right)) return isEmpty(left) && isEmpty(right);
  if (left instanceof Date || right instanceof Date)
    return new Date(left as string).getTime() === new Date(right as string).getTime();
  if (isScalarId(left) && isScalarId(right)) return String(left) === String(right);
  if (Array.isArray(left) && Array.isArray(right))
    return left.length === right.length && left.every((item, index) => same(item, right[index]));
  if (isRecord(left) && isRecord(right))
    return [...new Set([...Object.keys(left), ...Object.keys(right)])].every((key) =>
      same(left[key], right[key])
    );

  return left === right;
}

async function permits(
  field: Field,
  operation: AccessOperation,
  { req, id, data, stored }: FieldCheck,
  { sent, blockData }: Place
): Promise<boolean> {
  const rule = fieldRule(field, operation);

  if (!rule) return true;

  try {
    return !!(await rule({ req, id, data, doc: stored, siblingData: sent, blockData }));
  } catch {
    return false;
  }
}

const rowsOf = (value: unknown): Values[] =>
  Array.isArray(value) ? (value as unknown[]).filter(isRecord) : [];

const rowWithId = (rows: Values[], { id }: Values): Values | undefined =>
  isEmpty(id) ? undefined : rows.find((row) => String(row.id) === String(id));

/** The blocks inside a rich text value: a node holds the values of its block in `fields`. */
function embeddedRows(value: unknown): Values[] {
  if (Array.isArray(value)) return (value as unknown[]).flatMap(embeddedRows);
  if (!isRecord(value)) return [];
  const own =
    (value.type === "block" || value.type === "inlineBlock") && isRecord(value.fields)
      ? [value.fields]
      : [];

  return [...own, ...embeddedRows(value.root), ...embeddedRows(value.children)];
}

interface RowGroup {
  sent: Values[];
  stored: Values[];
  fieldsOf: (row: Values) => Field[];
  isBlock: boolean;
}

function rowGroupOf(field: Field, place: Place, check: FieldCheck): RowGroup | null {
  if (!isNamed(field)) return null;
  const sent = place.sent[field.name];
  const stored = place.stored?.[field.name];

  if (field.type === "array")
    return {
      sent: rowsOf(sent),
      stored: rowsOf(stored),
      fieldsOf: () => field.fields,
      isBlock: false,
    };
  if (field.type !== "blocks" && field.type !== "richText") return null;
  const isRichText = field.type === "richText";
  const types = isRichText
    ? embeddedBlocksOf(field, check.blocksBySlug)
    : blockTypesOf(field, check.blocksBySlug);

  return {
    sent: isRichText ? embeddedRows(sent) : rowsOf(sent),
    stored: isRichText ? embeddedRows(stored) : rowsOf(stored),
    fieldsOf: (row) => types.find((block) => block.slug === row.blockType)?.fields ?? [],
    isBlock: true,
  };
}

/**
 * The person cannot see this field, so the value they sent has no such field in the row. A row
 * is written whole: without the stored value the write would empty it.
 */
async function keepHiddenValue(
  field: Field & { name: string },
  check: FieldCheck,
  place: Place
): Promise<void> {
  const stored = place.stored?.[field.name];

  if (!place.inRow || isEmpty(stored)) return;
  if (!(await permits(field, "read", check, place))) place.sent[field.name] = stored;
}

/** The objects inside the value of a field that have fields of their own. */
function innerPlaces(
  field: Field & { name: string },
  place: Place,
  path: string,
  check: FieldCheck
): Array<{ fields: Field[]; place: Place }> {
  const sent = place.sent[field.name];
  const stored = place.stored?.[field.name];

  if (field.type === "group")
    return isRecord(sent)
      ? [
          {
            fields: field.fields,
            place: { ...place, sent, stored: isRecord(stored) ? stored : undefined, path },
          },
        ]
      : [];
  const rows = rowGroupOf(field, place, check);

  return (rows?.sent ?? []).map((row) => ({
    fields: rows?.fieldsOf(row) ?? [],
    place: {
      sent: row,
      stored: rowWithId(rows?.stored ?? [], row),
      path,
      blockData: rows?.isBlock ? row : place.blockData,
      inRow: true,
    },
  }));
}

async function deniedIn(fields: Field[], check: FieldCheck, place: Place): Promise<string[]> {
  const denied: string[] = [];

  for (const field of fields) {
    const layout = layoutFields(field);

    if (layout) {
      denied.push(...(await deniedIn(layout, check, place)));
      continue;
    }

    if (!isNamed(field)) continue;
    const sent = place.sent[field.name];
    const stored = place.stored?.[field.name];

    if (sent === undefined) {
      await keepHiddenValue(field, check, place);
      continue;
    }

    const path = place.path ? `${place.path}.${field.name}` : field.name;

    if (same(sent, stored)) continue;

    if (!(await permits(field, check.operation, check, place))) {
      denied.push(path);
      continue;
    }

    for (const inner of innerPlaces(field, place, path, check))
      denied.push(...(await deniedIn(inner.fields, check, inner.place)));
  }

  return denied;
}

/**
 * The fields of `check.data` that the person may not set, by path. A field that comes back with
 * its stored value is no change. A stored value that the person cannot see is put back into the
 * rows of `check.data`.
 */
export async function deniedFields(fields: Field[], check: FieldCheck): Promise<string[]> {
  const place = { sent: check.data, stored: check.stored, path: "", inRow: false };

  return [...new Set(await deniedIn(fields, check, place))];
}
