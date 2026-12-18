import { DEFAULT_SEO_THRESHOLDS, SHORT_TITLE_WIDTH_PX } from "../constants";
import type { SeoFieldKind } from "../server/generate/prompts";
import type { ResolvedSeoThresholds } from "../types/config";
import type { LengthUnit, RangeOverride } from "./measure";

export type FieldRange = Required<RangeOverride>;

export type FieldRanges = Record<SeoFieldKind, FieldRange>;

export function fieldRangesFor({
  titleWidth,
  metaDescriptionLength,
}: ResolvedSeoThresholds): FieldRanges {
  return {
    title: { min: SHORT_TITLE_WIDTH_PX, max: titleWidth.max },
    description: { min: metaDescriptionLength.min, max: metaDescriptionLength.max },
  };
}

export function fieldRangeOf(base: FieldRange, override: RangeOverride | undefined): FieldRange {
  return { min: override?.min ?? base.min, max: override?.max ?? base.max };
}

export const DEFAULT_FIELD_RANGES = fieldRangesFor(DEFAULT_SEO_THRESHOLDS);

export function generationRange(
  kind: SeoFieldKind,
  thresholds: ResolvedSeoThresholds,
  override?: RangeOverride
): FieldRange & { unit: LengthUnit } {
  return {
    ...fieldRangeOf(fieldRangesFor(thresholds)[kind], override),
    unit: kind === "title" ? "px" : "char",
  };
}
