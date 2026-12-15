import type { Where } from "payload";

const FIELDS = new Set(["id", "hasError", "processing", "workflowSlug"]);

export function matchesWhere(row: Record<string, unknown>, where: Where): boolean {
  return Object.entries(where).every(([key, condition]) => {
    if (key === "and" && Array.isArray(condition)) {
      return condition.every((part) => matchesWhere(row, part));
    }
    if (!FIELDS.has(key) || Array.isArray(condition) || !("equals" in condition)) {
      throw new Error(`the fake jobs collection does not evaluate "${key}"`);
    }
    return row[key] === condition.equals;
  });
}
