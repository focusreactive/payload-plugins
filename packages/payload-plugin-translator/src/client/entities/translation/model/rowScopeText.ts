import { plural } from "../../../shared/lib/text/plural.js";
import type { PlannedLocale } from "./RunPlan.types.js";

type ScopeFacts = Pick<PlannedLocale, "edited" | "scope" | "fields" | "total">;

export function rowScopeText({ edited, scope, fields, total }: ScopeFacts): string {
  if (edited) return `${fields} of ${total} fields`;
  if (scope.kind === "behind") return `Update · ${plural(fields, "field", "fields")}`;
  return `Whole document · ${plural(fields, "field", "fields")}`;
}
