import type { FieldTranslationNotice } from "../../../../types/wire/field-translation.js";

/**
 * What the last press led to. `previous` is the value from before the first translation of a series.
 */
export type ControlOutcome =
  | { kind: "idle" }
  | { kind: "translating"; previous: unknown }
  | { kind: "translated"; previous: unknown }
  | { kind: "failed"; previous: unknown; error: Error }
  | { kind: "noted"; notice: FieldTranslationNotice };

export type FieldControlView =
  | { kind: "hidden" }
  | { kind: "unsaved" }
  /** `hint` is the server's reason the row has no pair in the original. */
  | { kind: "unpaired"; hint: string }
  | { kind: "ready"; notice: FieldTranslationNotice | null }
  | { kind: "translating" }
  | { kind: "translated" }
  | { kind: "failed"; error: Error };
