"use client";

import { useForm } from "@payloadcms/ui";
import { conformed } from "./field/edits.js";
import { isTyped } from "./field/typedJson.js";
import type { TypedRoot } from "./field/typedJson.js";

const rowOf = (path: string) => {
  const keys = path.split(".");
  const row = keys.findLastIndex((key) => /^\d+$/u.test(key));
  if (row < 0) return undefined;
  return {
    list: keys.slice(0, row).join("."),
    own: Number(keys[row]),
    rest: keys.slice(row + 1).join("."),
  };
};

export const holdsNothing = (value: unknown) =>
  value == null || (Array.isArray(value) && value.length === 0);

export const useRowShape = (path: string, rows: boolean) => {
  const { dispatchFields, getDataByPath, setModified } = useForm();
  const row = rows ? rowOf(path) : undefined;

  const siblings = (): string[] => {
    if (!row) return [];
    const list = getDataByPath(row.list);
    const count = Array.isArray(list) ? list.length : 0;
    return Array.from({ length: count }, (_, at) => at)
      .filter((at) => at !== row.own)
      .map((at) => `${row.list}.${at}.${row.rest}`);
  };

  const spread = (shape: TypedRoot) => {
    const paths = siblings();
    for (const sibling of paths) {
      const own = getDataByPath(sibling);
      if (!(holdsNothing(own) || isTyped(own))) continue;
      dispatchFields({
        type: "UPDATE",
        path: sibling,
        value: conformed(shape, (own ?? []) as TypedRoot),
      });
    }
    if (paths.length) setModified(true);
  };

  const neighbour = (): TypedRoot | undefined =>
    siblings()
      .map((sibling) => getDataByPath(sibling))
      .find((value): value is TypedRoot => isTyped(value));

  return { neighbour, spread };
};
