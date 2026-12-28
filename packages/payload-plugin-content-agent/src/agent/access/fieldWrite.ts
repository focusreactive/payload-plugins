import type { Field, PayloadRequest } from "payload";
import { isRecord } from "../../borders.js";
import type { DocId } from "../../borders.js";
import { blockTypesOf, fieldRule, isNamed, layoutFields } from "./entities.js";
import type { AccessOperation, BlocksBySlug } from "./entities.js";
import { nodeRows } from "./richTextFields.js";
import { isEmpty, sameValue } from "./sameValue.js";

type Values = Record<string, unknown>;

/** The three states of a document that a write is compared with. */
export interface FieldWrite {
  operation: Exclude<AccessOperation, "read">;
  req: PayloadRequest;
  id?: DocId;
  /** The fields to write. The check changes them. */
  data: Values;
  /** The stored document as Payload shows it to the person. */
  view?: Values;
  /** The stored document with every field. */
  stored?: Values;
  /** An older state with every field. A row that comes back from it comes back whole. */
  old?: Values;
  blocksBySlug: BlocksBySlug;
}

export interface WriteFindings {
  /** The paths of the changes that the person may not make. They are taken out of the data. */
  closed: string[];
  /** The paths of new values for a field that holds a value which the person cannot see. */
  hidden: string[];
  /** The paths where the write sent the empty form in which the person sees a hidden value. */
  kept: string[];
  /** The number of changes that stay in the data. */
  changes: number;
}

interface Place {
  sent: Values;
  view: Values | undefined;
  stored: Values | undefined;
  old: Values | undefined;
  path: string;
  blockData?: Values;
  /** Inside a row, which is written whole. Outside of one, a field that is not sent stays. */
  inRow: boolean;
  /** Payload checks no field rule inside a rich text. */
  inRichText: boolean;
}

type NamedField = Field & { name: string };

/** Nothing is stored, also not inside a group. */
const isBlank = (value: unknown): boolean =>
  isEmpty(value) || (isRecord(value) && sameValue(value, {}));

const recordOr = (value: unknown): Values | undefined => (isRecord(value) ? value : undefined);

/** Payload gives a field rule the same arguments. */
async function permits(
  field: Field,
  { operation, req, id, data, stored }: FieldWrite,
  { sent, blockData }: Place
): Promise<boolean> {
  const rule = fieldRule(field, operation);

  if (!rule) return true;

  try {
    return !!(await rule({ req, id, data, doc: stored, siblingData: sent, blockData }));
  } catch (err) {
    console.warn(
      `[Content Agent] An access rule of the site failed, so its field stays closed:`,
      err instanceof Error ? err.message : err
    );

    return false;
  }
}

const rowsOf = (value: unknown): Values[] =>
  Array.isArray(value) ? (value as unknown[]).filter(isRecord) : [];

interface Row {
  id: unknown;
  kind: string;
  values: Values;
  fields: Field[];
}

/** The rows inside the value of a field: of an array, a blocks field or a rich text. */
function rowsIn(field: Field, value: unknown, { blocksBySlug, req }: FieldWrite): Row[] {
  if (field.type === "array")
    return rowsOf(value).map((values) => ({
      id: values.id,
      kind: "",
      values,
      fields: field.fields,
    }));
  if (field.type === "richText") return nodeRows(field, value, req);
  if (field.type !== "blocks") return [];
  const types = blockTypesOf(field, blocksBySlug);

  return rowsOf(value).map((values) => ({
    id: values.id,
    kind: String(values.blockType ?? ""),
    values,
    fields: types.find(({ slug }) => slug === values.blockType)?.fields ?? [],
  }));
}

/** A list or an object, which can hide a part of itself. */
const holdsValues = (value: unknown): boolean => typeof value === "object" && value !== null;

const withoutId = ({ id: _id, ...values }: Values): Values => values;

/**
 * The row that each sent row was before. A rewritten text can give a link a new id, and a tool can
 * send a row without one: such a row is the one with the same values.
 */
function earlierRows(sent: Row[], before: Row[]): Map<Row, Row> {
  const found = new Map<Row, Row>();
  const free = new Set(before);

  const match = (isSame: (row: Row, earlier: Row) => boolean) => {
    for (const row of sent) {
      if (found.has(row)) continue;
      const earlier = [...free].find(
        (candidate) => candidate.kind === row.kind && isSame(row, candidate)
      );

      if (!earlier) continue;
      found.set(row, earlier);
      free.delete(earlier);
    }
  };

  const hasSameId = (row: Row, { id }: Row) => !isEmpty(row.id) && String(row.id) === String(id);
  const hasSameValues = (row: Row, { values }: Row) =>
    sameValue(withoutId(row.values), withoutId(values));

  match((row, before) => hasSameId(row, before) && hasSameValues(row, before));
  match(hasSameId);
  match(hasSameValues);

  return found;
}

const sameRow = (left: Row, right: Row): boolean =>
  left.kind === right.kind && String(left.id ?? "") === String(right.id ?? "");

/**
 * The same row in another reading of the same state of the document. A link can have no id, and
 * two copies of a link can have one id: the place among such rows tells them apart.
 */
function twinOf(row: Row, rows: Row[], others: Row[]): Row | undefined {
  const place = rows.filter((other) => sameRow(row, other)).indexOf(row);

  return others.filter((other) => sameRow(row, other))[place];
}

/** Whether a row from an older state holds the visible values of the row. */
const agrees = (row: Row, older: Row): boolean =>
  Object.entries(row.values).every(
    ([name, value]) => holdsValues(value) || isEmpty(value) || sameValue(value, older.values[name])
  );

/** The objects inside the value of a field that have fields of their own, in the three states. */
function innerPlaces(
  field: NamedField,
  write: FieldWrite,
  place: Place,
  path: string
): Array<{ fields: Field[]; place: Place }> {
  const sent = place.sent[field.name];
  const view = place.view?.[field.name];
  const stored = place.stored?.[field.name];
  const old = place.old?.[field.name];

  if (field.type === "group")
    return isRecord(sent)
      ? [
          {
            fields: field.fields,
            place: {
              ...place,
              sent,
              view: recordOr(view),
              stored: recordOr(stored),
              old: recordOr(old),
              path,
            },
          },
        ]
      : [];
  const viewRows = rowsIn(field, view, write);
  const storedRows = rowsIn(field, stored, write);
  const rows = rowsIn(field, sent, write);
  const earlier = earlierRows(rows, viewRows);
  const oldRows = rowsIn(field, old, write);

  return rows.flatMap((row) => {
    const before = earlier.get(row);
    const twin = twinOf(row, rows, oldRows);
    const oldRow = twin && (!isEmpty(row.id) || agrees(row, twin)) ? twin : undefined;

    if (!before && oldRow) {
      Object.assign(row.values, oldRow.values);

      return [];
    }

    const full = before && twinOf(before, viewRows, storedRows);

    return {
      fields: row.fields,
      place: {
        sent: row.values,
        view: before?.values,
        stored: full?.values,
        old: oldRow?.values,
        path,
        blockData: field.type === "array" ? place.blockData : row.values,
        inRow: true,
        inRichText: place.inRichText || field.type === "richText",
      },
    };
  });
}

/** The value of the field has fields of its own. */
export const holdsFields = ({ type }: Field): boolean =>
  type === "group" || type === "array" || type === "blocks" || type === "richText";

/** Gives a field its stored value back. */
function keepStored({ name }: NamedField, { sent, stored, inRow }: Place): void {
  if (inRow && stored && name in stored) sent[name] = stored[name];
  else delete sent[name];
}

/** Takes a refused change out of the data. */
function takeBack(field: NamedField, write: FieldWrite, place: Place): void {
  const isNew = !place.stored && (place.inRow || write.operation === "create");
  const isRequired = "required" in field && field.required === true;

  // The tools of the site ask for a required field. Payload drops the value and sets its own.
  if (!(isNew && isRequired && !place.inRichText)) keepStored(field, place);
}

/** The create tool of the site asks also for a required field that Payload fills itself. */
const needsDefault = (
  field: NamedField,
  { operation }: FieldWrite,
  { stored }: Place
): field is NamedField & { defaultValue: string | number | boolean } =>
  operation === "create" &&
  !stored &&
  "required" in field &&
  field.required === true &&
  "defaultValue" in field &&
  ["string", "number", "boolean"].includes(typeof field.defaultValue);

async function checkField(
  field: NamedField,
  write: FieldWrite,
  place: Place,
  findings: WriteFindings
): Promise<void> {
  const { name } = field;
  const sent = place.sent[name];
  const view = place.view?.[name];
  const stored = place.stored?.[name];
  const path = place.path ? `${place.path}.${name}` : name;

  // The fields inside know their types, so there "3" and 3 can differ.
  const differsInside =
    holdsFields(field) && !isEmpty(sent) && JSON.stringify(sent) !== JSON.stringify(view);
  const isSame = sameValue(sent, view, field.type);

  if (isSame && !(differsInside && (await permits(field, write, place)))) {
    // The view leaves out what the person cannot see, so the stored value goes back.
    if (stored !== undefined && !sameValue(view, stored, field.type)) {
      if (isEmpty(view)) findings.kept.push(path);
      keepStored(field, place);
    }

    return;
  }

  if (isEmpty(view) && !isBlank(stored)) {
    findings.hidden.push(path);
    keepStored(field, place);

    return;
  }

  if (!(await permits(field, write, place))) {
    findings.closed.push(path);
    takeBack(field, write, place);

    return;
  }

  if (!holdsFields(field)) {
    findings.changes += 1;

    return;
  }

  for (const inner of innerPlaces(field, write, place, path))
    await checkFields(inner.fields, write, inner.place, findings);
  // A row that went away or moved is a change too, and so is new text between the rows.
  if (field.type !== "group" && !sameValue(place.sent[name], stored)) findings.changes += 1;
}

async function checkFields(
  fields: Field[],
  write: FieldWrite,
  place: Place,
  findings: WriteFindings
): Promise<void> {
  for (const field of fields) {
    const layout = layoutFields(field);

    if (layout) {
      await checkFields(layout, write, place, findings);
      continue;
    }

    if (!isNamed(field)) continue;

    if (place.sent[field.name] !== undefined) {
      await checkField(field, write, place, findings);
      continue;
    }

    const stored = place.stored?.[field.name];

    if (needsDefault(field, write, place)) place.sent[field.name] = field.defaultValue;
    // Payload finds the old row by its id, but the id can be gone, and inside a rich text it does
    // not look at all.
    if (place.inRow && !isEmpty(stored) && isEmpty(place.view?.[field.name]))
      place.sent[field.name] = stored;
  }
}

/**
 * Makes `write.data` a write that the person may make: a value that they cannot see goes back to
 * its place, and a change that they may not make is taken out. A field that comes back as the
 * person sees it is no change.
 */
export async function fitFields(fields: Field[], write: FieldWrite): Promise<WriteFindings> {
  const findings: WriteFindings = { closed: [], hidden: [], kept: [], changes: 0 };
  const { data: sent, view, stored, old } = write;
  const place = { sent, view, stored, old, path: "", inRow: false, inRichText: false };

  await checkFields(fields, write, place, findings);

  return {
    ...findings,
    closed: [...new Set(findings.closed)],
    hidden: [...new Set(findings.hidden)],
  };
}
