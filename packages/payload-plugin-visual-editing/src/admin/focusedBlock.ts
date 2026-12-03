import { FIELD_PATH_SEPARATOR, isRowIndex } from "../shared/fieldKey.js";
import { rowKeyOfFormPath } from "../shared/blockKey.js";
import { FIELD_ID_PREFIX, FIELD_ID_SEPARATOR } from "./fieldDomId.js";

type FormRows = Parameters<typeof rowKeyOfFormPath>[1];

export type FocusedTarget = { key: string; scope: "field" | "row" };

const ROW_CONTAINER = /^(.+)-row-(\d+)$/u;

const pathOfWrapperId = (id: string): string | null =>
  id.startsWith(FIELD_ID_PREFIX)
    ? id.slice(FIELD_ID_PREFIX.length).replaceAll(FIELD_ID_SEPARATOR, FIELD_PATH_SEPARATOR)
    : null;

// The path of the field the focus is in, from the wrapper id Payload gives it (`field-blocks__3__title`). The wrapper
// of an array or blocks field holds rows, so it is not the field; a field the form state does not hold yet (a row
// never opened) is still the field the wrapper names.
const fieldPathOf = (target: Element, formState: FormRows): string | null => {
  for (let at: Element | null = target; at; at = at.parentElement) {
    const path = pathOfWrapperId(at.id);
    if (path !== null && formState[path]?.rows === undefined) return path;
  }
  return null;
};

// The row key of the deepest row on the path of a field whose row ids the form state holds: a row it does not hold
// ends the walk, so the answer is the nearest row that can be named, never a row of another block.
const rowOnThePathOf = (fieldPath: string, formState: FormRows): FocusedTarget | null => {
  const segments = fieldPath.split(FIELD_PATH_SEPARATOR);
  let row: string | null = null;
  for (const [index, segment] of segments.entries()) {
    if (!isRowIndex(segment)) continue;
    const found = rowKeyOfFormPath(
      segments.slice(0, index + 1).join(FIELD_PATH_SEPARATOR),
      formState
    );
    if (found === null) break;
    row = found;
  }
  return row === null ? null : { key: row, scope: "row" };
};

const arrayPathOf = (prefix: string, formState: FormRows): string | null =>
  Object.keys(formState).find(
    (path) =>
      formState[path]?.rows !== undefined && path.replaceAll(FIELD_PATH_SEPARATOR, "-") === prefix
  ) ?? null;

/**
 * What the editor works on, from where the focus or the click is. In a field: the field, by its key with the ids of
 * its rows; where one of those rows is not known, the nearest row that is. Otherwise, in the header of a row, the
 * deepest row whose container id is exactly the path of an array or blocks field of the form and an index
 * (`blocks-row-2`, `blocks-2-cards-row-0`; the ids of Payload's scroll containers, `scroll-…-row-0`, match no path).
 */
export const focusedTargetOf = (target: Element, formState: FormRows): FocusedTarget | null => {
  const fieldPath = fieldPathOf(target, formState);
  if (fieldPath !== null) {
    const key = rowKeyOfFormPath(fieldPath, formState);
    return key !== null ? { key, scope: "field" } : rowOnThePathOf(fieldPath, formState);
  }
  for (let at: Element | null = target; at; at = at.parentElement) {
    const found = ROW_CONTAINER.exec(at.id);
    const arrayPath = found && arrayPathOf(found[1] ?? "", formState);
    if (!found || arrayPath === null) continue;
    const key = rowKeyOfFormPath(`${arrayPath}${FIELD_PATH_SEPARATOR}${found[2]}`, formState);
    if (key !== null) return { key, scope: "row" };
  }
  return null;
};
