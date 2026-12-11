import type { OwnRowStep, Walk } from "./PathWalk.types.js";

export const isIndexSegment = (segment: string): boolean => {
  return segment !== "" && [...segment].every((char) => char >= "0" && char <= "9");
};

export const childData = (data: unknown, key: string): unknown => {
  return data != null && typeof data === "object"
    ? (data as Record<string, unknown>)[key]
    : undefined;
};

export const deeper = (walk: Walk, by: number, perLocale = walk.perLocale): Walk => {
  return {
    ...walk,
    next: walk.next + by,
    perLocale,
  };
};

type ListKind = { localized: boolean | undefined; isBlocks: boolean };

export function intoRow(
  walk: Walk,
  list: ListKind,
  row: { hasData: boolean; item: unknown }
): Walk | "missing" {
  const perLocale = walk.perLocale || list.localized === true;
  if (!perLocale) return deeper(walk, 2);
  if (row.hasData && row.item === undefined) return "missing";
  const step: OwnRowStep = { at: walk.next + 1, isBlocks: list.isBlocks };
  return { next: walk.next + 2, perLocale, ownRows: [...walk.ownRows, step] };
}
