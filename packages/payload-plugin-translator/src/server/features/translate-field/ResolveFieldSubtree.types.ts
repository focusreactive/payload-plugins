import type { FieldLike } from "../../../core/kernel/field-traversal/index.js";

/**
 * `excluded`: a translatable leaf opted out with `withFieldTranslation({ exclude })`; checked here too, or
 * naming the path would bypass the opt-out the document run honours.
 * `not-localized`: a translatable leaf not marked `localized` itself; the whole package leaves it alone.
 * `inside-blocks`: a row on the path cannot be resolved — no `doc`, no row there, or an unknown `blockType`.
 */
export type FieldSubtreeResolution =
  | {
      status: "resolved";
      schema: FieldLike[];
      sourceData: Record<string, unknown>;
      fieldName: string;
    }
  | { status: "not-found" }
  | { status: "not-translatable" }
  | { status: "excluded" }
  | { status: "stored-once" }
  | { status: "not-localized" }
  | { status: "inside-blocks" };

/**
 * A path that names a field, but not one this route can translate.
 */
export type UnresolvedBecause = Exclude<FieldSubtreeResolution["status"], "resolved" | "not-found">;
