import type { LocaleRow } from "./localeRow.js";

export type RebuildTarget = {
  readonly label: string;
  readonly row: LocaleRow["kind"];
};

export type RebuildWords = {
  readonly question: string;
  readonly consequence: string;
  readonly confirm: string;
  readonly item: { readonly label: string; readonly reason: string | null };
};

export type BatchRebuildWords = {
  readonly question: string;
  readonly consequence: string;
  readonly confirm: string;
};
