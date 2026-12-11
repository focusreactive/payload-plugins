import type { TranslatorGate } from "./TranslatorAccess.types.js";

export type GuardedTargetSource = {
  readonly target: { readonly path: string; readonly exportName?: string };
  readonly gate: TranslatorGate;
  readonly props: Readonly<Record<string, unknown>>;
};
