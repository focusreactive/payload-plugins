export type FieldTranslationReason =
  | "block-unresolved"
  | "unpaired-row"
  | "not-translatable"
  | "not-localized"
  | "stored-once"
  | "excluded"
  | "nothing-translatable"
  | "too-long";

export type FieldTranslationNotice = {
  level: "info" | "warning";
  reason: FieldTranslationReason;
  message: string;
};

export type FieldTranslationResult =
  | { status: "translated"; value: unknown }
  | { status: "noop"; notice: FieldTranslationNotice };
