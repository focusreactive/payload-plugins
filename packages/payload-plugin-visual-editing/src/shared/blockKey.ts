import { FIELD_PATH_SEPARATOR, isRowIndex } from "./fieldKey.js";

type Rows = Readonly<
  Record<
    string,
    | { readonly rows?: readonly { readonly id: number | string }[]; readonly value?: unknown }
    | undefined
  >
>;

/** `blocks.2.title` (form path, row indexes) to `blocks.<rowId>.title` (page key, row ids); null when a row is not in the form state. */
export const rowKeyOfFormPath = (formPath: string, formState: Rows): string | null => {
  const key: string[] = [];
  const walked: string[] = [];
  for (const segment of formPath.split(FIELD_PATH_SEPARATOR)) {
    if (isRowIndex(segment)) {
      const row = formState[walked.join(FIELD_PATH_SEPARATOR)]?.rows?.[Number(segment)];
      if (!row) return null;
      key.push(String(row.id));
    } else {
      key.push(segment);
    }
    walked.push(segment);
  }
  return key.join(FIELD_PATH_SEPARATOR);
};

export const blockKeysToTry = (key: string): string[] => {
  const segments = key.split(FIELD_PATH_SEPARATOR);
  const keys: string[] = [];
  for (let length = segments.length; length >= 2; length -= 1) {
    keys.push(segments.slice(0, length).join(FIELD_PATH_SEPARATOR));
  }
  return keys;
};

export const keyIsInside = (candidate: string, block: string): boolean =>
  candidate === block || candidate.startsWith(`${block}${FIELD_PATH_SEPARATOR}`);
