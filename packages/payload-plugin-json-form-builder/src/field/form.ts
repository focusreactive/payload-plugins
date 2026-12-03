import { blankRow, HIDDEN, isObject, isTyped } from "./typedJson.js";
import type { TypedNode } from "./typedJson.js";

type Node = Record<string, unknown>;

const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b))
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((entry, at) => same(entry, b[at]))
    );
  if (!isObject(a) || !isObject(b)) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => same(a[key], b[key]));
};

const ROW_MARK = { name: HIDDEN, type: "checkbox", value: true };

const unmarked = (row: unknown[]) => row.filter((field) => !same(field, ROW_MARK));

const contentKeys = (node: Node) =>
  node.type === "array"
    ? ["value", "hidden", "rows", "fields"]
    : Array.isArray(node.fields)
      ? ["value", "hidden", "fields"]
      : ["value", "hidden"];

const formOf = (node: Node) => {
  const content = contentKeys(node);
  return Object.fromEntries(Object.entries(node).filter(([key]) => !content.includes(key)));
};

const listFits = (before: unknown, after: unknown): boolean =>
  Array.isArray(before) &&
  Array.isArray(after) &&
  before.length === after.length &&
  before.every((node, at) => fits(node, after[at]));

const rowsOf = (node: Node): unknown[][] =>
  Array.isArray(node.rows) ? node.rows.filter((row) => Array.isArray(row)) : [];

// Stored values are only checked where they are filled in, so a hidden part can hold anything.
const blankOf = (row: unknown[]): unknown[][] => {
  try {
    return [blankRow(row as TypedNode[])];
  } catch {
    return [];
  }
};

// A new row is a blank copy of an existing one, and a duplicated row is a copy as it is.
const rowsFit = (before: Node, after: Node): boolean => {
  if (after.rows !== undefined && !Array.isArray(after.rows)) return false;
  const shape = rowsOf(before)[0] ?? (Array.isArray(before.fields) ? before.fields : []);
  const allowed = [shape, ...rowsOf(before)].map(unmarked).flatMap((row) => [row, ...blankOf(row)]);
  const fitsOne = (row: unknown) =>
    Array.isArray(row) && allowed.some((own) => listFits(own, unmarked(row)));
  return (
    (after.fields === undefined || fitsOne(after.fields)) &&
    ((after.rows as unknown[] | undefined) ?? []).every(fitsOne)
  );
};

const fits = (before: unknown, after: unknown): boolean => {
  if (!isObject(before) || !isObject(after) || before.readOnly === true) return same(before, after);
  if (!same(formOf(before), formOf(after))) return false;
  if (before.type === "array") return rowsFit(before, after);
  if (Array.isArray(before.fields)) return listFits(before.fields, after.fields);
  return true;
};

const sectionsOf = (value: unknown): Node[] | undefined => {
  if (value === null || value === undefined || (Array.isArray(value) && value.length === 0))
    return [];
  return isTyped(value) ? (value as Node[]) : undefined;
};

const named = (nodes: Node[], name: unknown) => nodes.filter((node) => node.name === name);

// What a form's user may do without building it, as the form itself offers it: fill values in,
// hide, reorder and delete sections, and add, hide, reorder and delete list rows.
export const changesOnlyContent = (previous: unknown, next: unknown): boolean => {
  const before = sectionsOf(previous);
  const after = sectionsOf(next);
  if (!before || !after) return same(previous, next);
  return (
    after.every((section) => {
      const own = named(before, section.name);
      return named(after, section.name).length <= own.length && fits(own[0], section);
    }) &&
    before.every((section) => section.readOnly !== true || named(after, section.name).length > 0)
  );
};
