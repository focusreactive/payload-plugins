import { rowKeyOfFormPath } from "../shared/blockKey.js";
import { FIELD_PATH_SEPARATOR } from "../shared/fieldKey.js";
import { FIELD_ID_PREFIX, FIELD_ID_SEPARATOR } from "./fieldDomId.js";

type FormRows = Parameters<typeof rowKeyOfFormPath>[1];

export type FocusedTarget = { key: string; scope: "field" | "row" };

const ROW_CONTAINER = /^(.+)-row-(\d+)$/u;

const arrayPathOf = (prefix: string, formState: FormRows): string | null =>
  Object.keys(formState).find(
    (path) =>
      formState[path]?.rows !== undefined && path.replaceAll(FIELD_PATH_SEPARATOR, "-") === prefix
  ) ?? null;

// A leaf field of the form: the wrapper ids of Payload (`field-blocks__0__title`) name its path, which the form
// state holds; the wrapper of an array or blocks field holds rows instead, and the row decides.
const leafPathOf = (id: string, formState: FormRows): string | null => {
  if (!id.startsWith(FIELD_ID_PREFIX)) return null;
  const path = id
    .slice(FIELD_ID_PREFIX.length)
    .replaceAll(FIELD_ID_SEPARATOR, FIELD_PATH_SEPARATOR);
  const entry = formState[path];
  return entry !== undefined && entry.rows === undefined ? path : null;
};

/**
 * What the editor works on, from where the focus or the click is: the field (its key with row ids) when it is in a
 * leaf field, else the deepest row of a blocks or array field that holds it, from the ids Payload gives the row
 * containers (`blocks-row-2`, `blocks-2-cards-row-0`); null elsewhere. Rich text, uploads, relationships and
 * selects resolve through the wrapper of their field, so the focus inside them names the field.
 */
export const focusedTargetOf = (target: Element, formState: FormRows): FocusedTarget | null => {
  for (let at: Element | null = target; at; at = at.parentElement) {
    const path = leafPathOf(at.id, formState);
    if (path !== null) {
      const key = rowKeyOfFormPath(path, formState);
      if (key !== null) return { key, scope: "field" };
    }
    const found = ROW_CONTAINER.exec(at.id);
    if (!found) continue;
    const arrayPath = arrayPathOf(found[1] ?? "", formState);
    if (arrayPath === null) continue;
    const key = rowKeyOfFormPath(`${arrayPath}${FIELD_PATH_SEPARATOR}${found[2]}`, formState);
    if (key !== null) return { key, scope: "row" };
  }
  return null;
};
