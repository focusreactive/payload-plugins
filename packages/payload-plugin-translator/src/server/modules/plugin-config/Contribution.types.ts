import type { TranslatorGate } from "../../../types/TranslatorAccess.types";
import type { ComponentColumn, ComponentSlot } from "./ComponentContext.interface";
import type { TranslationComponent } from "./TranslationComponent.interface";

export type SlotContribution = {
  readonly kind: "slot";
  readonly slot: ComponentSlot;
  readonly gate: TranslatorGate;
};

export type ColumnContribution = {
  readonly kind: "column";
  readonly column: ComponentColumn;
  readonly gate: TranslatorGate;
};

export type Contribution = SlotContribution | ColumnContribution;

export type AttachedComponent = {
  readonly component: TranslationComponent;
  readonly contributions: readonly Contribution[];
};
