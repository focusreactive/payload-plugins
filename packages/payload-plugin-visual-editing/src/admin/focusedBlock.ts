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

// Payload wraps a field in `field-blocks__3__title`; array/blocks wrappers hold rows, so they are not fields.
const fieldPathOf = (target: Element, formState: FormRows): string | null => {
  for (let at: Element | null = target; at; at = at.parentElement) {
    const path = pathOfWrapperId(at.id);
    if (path !== null && formState[path]?.rows === undefined) return path;
  }
  return null;
};

// Stops at the first row missing from the form state, so it never returns a row of another block.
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

/** Row header containers are `blocks-row-2` / `blocks-2-cards-row-0`; Payload's `scroll-…-row-0` containers must not match. */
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
