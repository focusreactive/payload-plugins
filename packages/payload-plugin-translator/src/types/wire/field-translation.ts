export type FieldTranslationReason =
  | "block-unresolved"
  | "unpaired-row"
  | "not-translatable"
  | "excluded"
  | "nothing-translatable";

export type FieldTranslationNotice = {
  level: "info" | "warning";
  reason: FieldTranslationReason;
  message: string;
};

export type FieldTranslationResult =
  | { status: "translated"; value: unknown }
  | { status: "noop"; notice: FieldTranslationNotice };
