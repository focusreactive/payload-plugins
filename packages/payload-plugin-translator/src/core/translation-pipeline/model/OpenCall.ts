import type { TranslatableValue } from "../../domain/translation-providers/index.js";
import type { ParsedCallBudget, PlannedCall, PlannedValue } from "./CallPlan.types.js";
import { weigh } from "./weigh.js";

export class OpenCall {
  private pieces: PlannedValue[] = [];
  private characters = 0;
  private entries = 0;

  private readonly budget: ParsedCallBudget;

  constructor(budget: ParsedCallBudget) {
    this.budget = budget;
  }

  fits(values: readonly TranslatableValue[]): boolean {
    const weight = values.reduce(
      (sum, value) => {
        const one = weigh(value);
        return { characters: sum.characters + one.characters, entries: sum.entries + one.entries };
      },
      { characters: 0, entries: 0 }
    );
    return (
      this.characters + weight.characters <= this.budget.maxCharacters &&
      this.entries + weight.entries <= this.budget.maxEntries
    );
  }

  take(piece: PlannedValue): void {
    const weight = weigh(piece.value);
    this.characters += weight.characters;
    this.entries += weight.entries;
    this.pieces.push(piece);
  }

  close(): PlannedCall | undefined {
    if (this.pieces.length === 0) return undefined;
    const call = { values: this.pieces };
    this.pieces = [];
    this.characters = 0;
    this.entries = 0;
    return call;
  }

  get isEmpty(): boolean {
    return this.pieces.length === 0;
  }
}
