"use client";

import { useForm } from "@payloadcms/ui";
import { blankSection, reworn } from "./field/edits.js";
import { isTyped } from "./field/typedJson.js";
import type { TypedNode, TypedRoot } from "./field/typedJson.js";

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

export const useRowSections = (path: string, rows: boolean) => {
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

  const offered = (own: TypedRoot): TypedNode[] => {
    const found = new Map<string, TypedNode>();
    for (const sibling of siblings()) {
      const value = getDataByPath(sibling);
      if (!isTyped(value)) continue;
      for (const section of value) {
        if (section.name && !found.has(section.name)) found.set(section.name, section);
      }
    }
    const taken = new Set(own.map((section) => section.name));
    return [...found.values()]
      .filter((section) => !taken.has(section.name))
      .map((section) => {
        const { hidden: _hidden, ...bare } = blankSection(section);
        return bare as TypedNode;
      });
  };

  const spread = (sections: TypedRoot) => {
    let changed = false;
    for (const sibling of siblings()) {
      const value = getDataByPath(sibling);
      if (!isTyped(value)) continue;
      const next = reworn(sections, value);
      if (JSON.stringify(next) === JSON.stringify(value)) continue;
      dispatchFields({ type: "UPDATE", path: sibling, value: next });
      changed = true;
    }
    if (changed) setModified(true);
  };

  return { offered, spread };
};
