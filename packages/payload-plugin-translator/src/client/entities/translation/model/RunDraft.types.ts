import type { IsoDateTime, LocaleCode } from "../../../../types/wire/primitives.js";
import type { ListAnswers } from "./DocumentEnqueue.types.js";
import type { FieldSelection } from "./FieldSelection.types.js";

export type RunKey = IsoDateTime | null;

export type LocalePick = {
  readonly selection: FieldSelection;
  readonly answers: Readonly<ListAnswers>;
};

export type RunDraft = {
  readonly runKey: RunKey;
  readonly tickOverrides: Readonly<Record<LocaleCode, boolean>>;
  readonly editedPicks: Readonly<Record<LocaleCode, LocalePick>>;
};

export type TickChange = {
  readonly locale: LocaleCode;
  readonly ticked: boolean;
  readonly defaultTicked: boolean;
};

export type PickChange = {
  readonly locale: LocaleCode;
  readonly pick: LocalePick;
  readonly defaultTicked: boolean;
};
