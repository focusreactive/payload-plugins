import { TranslatorBug } from "../../errors/TranslatorBug.js";
import type { IdPath } from "../../domain/content-projection/idPath.js";
import type { TranslatableValue } from "../../domain/translation-providers/index.js";
import { cutValue } from "./boundaries.js";
import type { CallPlan, PlannedCall, PlannedValue } from "./CallPlan.js";
import type { ParsedCallBudget } from "./readCallBudget.js";
import { weigh } from "./weigh.js";

export type PlanArgs = {
  readonly values: Readonly<Record<number, TranslatableValue>>;
  /** The fold address of each index, parallel to the text map's index order. */
  readonly addresses: readonly IdPath[];
  readonly budget: ParsedCallBudget;
  readonly sourceLng: string;
};

type Group = { readonly indices: readonly number[] };

type Member = { readonly index: number; readonly value: TranslatableValue };

/**
 * The two arrive from one loop in the walk collector and are parallel by construction. A plan that
 * promises to account for every index cannot silently drop one, so a disagreement is a defect here
 * rather than a quietly shorter plan.
 */
function refuseAMismatchedMap(
  values: Readonly<Record<number, TranslatableValue>>,
  addresses: readonly IdPath[]
): void {
  const count = Object.keys(values).length;
  if (count === addresses.length) return;
  throw new TranslatorBug(
    `planCalls was given ${count} values and ${addresses.length} addresses; they must be parallel`
  );
}

const whole = (index: number, value: TranslatableValue): PlannedValue => ({
  index,
  part: 0,
  ofParts: 1,
  value,
});

const membersOf = (group: Group, values: Readonly<Record<number, TranslatableValue>>): Member[] =>
  group.indices.flatMap((index) => {
    const value = values[index];
    return value ? [{ index, value }] : [];
  });

/** Consecutive indices sharing a fold address are one leaf, and a leaf is packed whole or not at all. */
function groupsOf(addresses: readonly IdPath[]): Group[] {
  const groups: Group[] = [];
  let open: number[] = [];
  let openAddress: IdPath | undefined;

  for (const [index, address] of addresses.entries()) {
    if (address !== openAddress && open.length > 0) {
      groups.push({ indices: open });
      open = [];
    }
    openAddress = address;
    open.push(index);
  }
  if (open.length > 0) groups.push({ indices: open });
  return groups;
}

class OpenCall {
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

/**
 * Divides the text map into calls that each stay inside both ceilings.
 *
 * Three rungs, tried in order: a whole leaf, then one value, then the parts a value can be cut
 * into. An index that survives all three is reported rather than sent — no call could carry it.
 */
export function planCalls(args: PlanArgs): CallPlan {
  const { values, addresses, budget, sourceLng } = args;
  refuseAMismatchedMap(values, addresses);
  const calls: PlannedCall[] = [];
  const oversized: number[] = [];
  const open = new OpenCall(budget);

  const closeOpenCall = (): void => {
    const call = open.close();
    if (call) calls.push(call);
  };

  /** Next fit: the open call, or a fresh one. False when not even a fresh call can hold it. */
  const place = (piece: PlannedValue): boolean => {
    if (open.fits([piece.value])) {
      open.take(piece);
      return true;
    }
    closeOpenCall();
    if (!open.fits([piece.value])) return false;
    open.take(piece);
    return true;
  };

  const fitsAlone = (value: TranslatableValue): boolean => {
    const weight = weigh(value);
    return weight.characters <= budget.maxCharacters && weight.entries <= budget.maxEntries;
  };

  /** Parts are placed all or none: a half-placed value would come back in two languages. */
  const placeParts = (index: number, value: TranslatableValue): void => {
    const parts = cutValue(value, sourceLng, budget.maxCharacters);
    if (!parts || !parts.every(fitsAlone)) {
      oversized.push(index);
      return;
    }
    for (const [order, part] of parts.entries()) {
      place({ index, part: order, ofParts: parts.length, value: part });
    }
  };

  const takeWholeGroup = (members: readonly Member[]): boolean => {
    if (!open.fits(members.map((member) => member.value))) return false;
    for (const member of members) open.take(whole(member.index, member.value));
    return true;
  };

  for (const group of groupsOf(addresses)) {
    const members = membersOf(group, values);
    if (members.length === 0) continue;
    if (takeWholeGroup(members)) continue;

    closeOpenCall();
    if (takeWholeGroup(members)) continue;

    for (const { index, value } of members) {
      if (!place(whole(index, value))) placeParts(index, value);
    }
  }

  closeOpenCall();
  return { calls, oversized };
}
