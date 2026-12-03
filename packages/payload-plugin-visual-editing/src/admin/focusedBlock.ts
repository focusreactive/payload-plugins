import { FIELD_PATH_SEPARATOR } from "../shared/fieldKey.js";
import { rowKeyOfFormPath } from "../shared/blockKey.js";

type FormRows = Parameters<typeof rowKeyOfFormPath>[1];

const ROW_CONTAINER = /^(.+)-row-(\d+)$/u;

const arrayPathOf = (prefix: string, formState: FormRows): string | null =>
  Object.keys(formState).find(
    (path) =>
      formState[path]?.rows !== undefined && path.replaceAll(FIELD_PATH_SEPARATOR, "-") === prefix
  ) ?? null;

/**
 * The key, with row ids, of the deepest row of a blocks or array field that holds `target`, from the ids Payload
 * gives the row containers (`blocks-row-2`, `blocks-2-cards-row-0`); null outside a row.
 */
export const focusedBlockKeyOf = (target: Element, formState: FormRows): string | null => {
  for (let at: Element | null = target; at; at = at.parentElement) {
    const found = ROW_CONTAINER.exec(at.id);
    if (!found) continue;
    const arrayPath = arrayPathOf(found[1] ?? "", formState);
    if (arrayPath === null) continue;
    return rowKeyOfFormPath(`${arrayPath}${FIELD_PATH_SEPARATOR}${found[2]}`, formState);
  }
  return null;
};
