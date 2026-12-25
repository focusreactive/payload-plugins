import type { BreakdownGroup, BreakdownModel } from "../../types";

// Group keys are field values, so the Other row needs a key no value can take.
const OTHER_KEY = "\u0000other";

export const withOther = <Label>(
  { groups, other }: BreakdownModel,
  label: Label
): (Omit<BreakdownGroup, "label"> & { label: string | Label })[] =>
  other ? [...groups, { key: OTHER_KEY, label, value: other }] : groups;
