import { isFieldExcludedFromTranslation, isTranslatableField } from "../../shared/index.js";
import { isLocalizedFieldLike } from "../../../core/domain/content-projection/translatableLeaf.js";
import { findFieldByPath, type FieldLike } from "../../../core/kernel/field-traversal/index.js";
import type { FieldSubtreeResolution } from "./ResolveFieldSubtree.types.js";

/**
 * A dotted field path's segments, trimmed, blank ones dropped.
 */
export const segmentsOf = (path: string): string[] => {
  return path
    .split(".")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
};

/**
 * Maps a field path to the one-leaf `{ schema, sourceData }` that `translateContent` takes, with `value` as
 * the leaf's source value. Pass the document as `doc` to cross a `blocks` row; without it such a path
 * answers `inside-blocks`.
 */
export function resolveFieldSubtree(
  rootFields: FieldLike[],
  fieldPath: string,
  value: unknown,
  doc?: unknown
): FieldSubtreeResolution {
  const segments = segmentsOf(fieldPath);
  if (segments.length === 0) return { status: "not-found" };

  const result = findFieldByPath(rootFields, segments, doc);
  switch (result.status) {
    case "leaf":
      if (!isTranslatableField(result.field)) return { status: "not-translatable" };
      if (isFieldExcludedFromTranslation(result.field)) return { status: "excluded" };
      if (result.field.storedOnce) return { status: "stored-once" };
      if (!isLocalizedFieldLike(result.field)) return { status: "not-localized" };
      return {
        status: "resolved",
        schema: [result.field],
        sourceData: { [result.field.name]: value },
        fieldName: result.field.name,
      };
    case "container":
      return { status: "not-translatable" };
    case "inside-blocks":
    case "own-row-missing":
      return { status: "inside-blocks" };
    case "not-found":
      return { status: "not-found" };
  }
}
