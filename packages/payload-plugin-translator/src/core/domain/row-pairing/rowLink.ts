import { isObject } from "../../kernel/utils/isObject.js";

export const ROW_LINK_FIELD = "translatorKitSource";

export const linkOf = (row: unknown): string | null => {
  if (!isObject(row)) return null;
  const link = row[ROW_LINK_FIELD];
  return typeof link === "string" && link !== "" ? link : null;
};

export const isUnlinkedList = (target: readonly unknown[]): boolean => {
  return target.length > 0 && target.every((row) => linkOf(row) === null);
};
