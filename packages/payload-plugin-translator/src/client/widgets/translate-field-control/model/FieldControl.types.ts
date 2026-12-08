import type { FieldTranslationNotice } from "../../../../types/wire/field-translation.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { LocaleChoice } from "../../../entities/translation/index.js";

/**
 * What the last press led to. `previous` is the value from before the first translation of a series.
 */
export type ControlOutcome =
  | { kind: "idle" }
  | { kind: "translating"; previous: unknown; target: LocaleCode }
  | { kind: "translated"; previous: unknown; target: LocaleCode }
  | { kind: "failed"; previous: unknown; target: LocaleCode; error: Error }
  | { kind: "noted"; notice: FieldTranslationNotice; target: LocaleCode };

export type FieldControlView =
  | { kind: "hidden" }
  | { kind: "unpaired"; hint: FieldTranslationNotice["message"] }
  | { kind: "ready"; notice: FieldTranslationNotice | null }
  | { kind: "translating" }
  | { kind: "translated" }
  | { kind: "failed"; error: Error };

export type LocalePair = { original: LocaleChoice; target: LocaleChoice };
