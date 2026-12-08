import type { PlannedLocale } from "./RunPlan.types.js";

export function rowScopeText({ fields, total }: Pick<PlannedLocale, "fields" | "total">): string {
  if (total === 0) return "Whole document";
  return `${fields} of ${total} fields`;
}
