import type { Where } from "payload";

import { getByPath } from "../../../../../shared/utils/getByPath.js";

const FIELDS = new Set(["id", "hasError", "processing", "workflowSlug", "input.handle"]);

export function matchesWhere(row: Record<string, unknown>, where: Where): boolean {
  return Object.entries(where).every(([key, condition]) => {
    if (key === "and" && Array.isArray(condition)) {
      return condition.every((part) => matchesWhere(row, part));
    }
    if (!FIELDS.has(key) || Array.isArray(condition)) {
      throw new Error(`the fake jobs collection does not evaluate "${key}"`);
    }
    if ("equals" in condition) return getByPath(row, key) === condition.equals;
    if ("in" in condition && Array.isArray(condition.in)) {
      return condition.in.includes(getByPath(row, key));
    }
    throw new Error(`the fake jobs collection does not evaluate "${key}" this way`);
  });
}
