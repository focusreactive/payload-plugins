import type {
  TranslatableValue,
  TranslatedValue,
} from "../../domain/translation-providers/index.js";

export type ParsedCallBudget = {
  readonly maxCharacters: number;
  readonly maxEntries: number;
};

export type PlannedValue = {
  readonly textMapIndex: number;
  readonly partIndex: number;
  readonly partCount: number;
  readonly value: TranslatableValue;
};

export type PlannedCall = {
  readonly values: readonly PlannedValue[];
};

export type CallPlan = {
  readonly calls: readonly PlannedCall[];
  readonly tooLargeToSend: readonly number[];
};

export type AnsweredPart = {
  readonly piece: PlannedValue;
  readonly answer: TranslatedValue | undefined;
};

export type Member = { readonly index: number; readonly value: TranslatableValue };
