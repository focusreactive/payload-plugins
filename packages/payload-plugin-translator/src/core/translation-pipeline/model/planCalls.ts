import { TranslatorBug } from "../../errors/TranslatorBug.js";
import type { IdPath } from "../../domain/content-projection/idPath.js";
import type { TranslatableValue } from "../../domain/translation-providers/index.js";
import { cutValue } from "./boundaries.js";
import type {
  CallPlan,
  ParsedCallBudget,
  PlannedCall,
  Member,
  PlannedValue,
} from "./CallPlan.types.js";
import { leavesOf, membersOf } from "./leaves.js";
import { OpenCall } from "./OpenCall.js";
import { weigh } from "./weigh.js";

export type PlanArgs = {
  readonly values: Readonly<Record<number, TranslatableValue>>;
  readonly addressByIndex: readonly IdPath[];
  readonly budget: ParsedCallBudget;
  readonly sourceLng: string;
};

function refuseAMismatchedMap(
  values: Readonly<Record<number, TranslatableValue>>,
  addressByIndex: readonly IdPath[]
): void {
  const count = Object.keys(values).length;
  if (count === addressByIndex.length) return;
  throw new TranslatorBug(
    `planCalls was given ${count} values and ${addressByIndex.length} addresses; they must be parallel`
  );
}

const whole = (textMapIndex: number, value: TranslatableValue): PlannedValue => {
  return {
    textMapIndex,
    partIndex: 0,
    partCount: 1,
    value,
  };
};

export function planCalls(args: PlanArgs): CallPlan {
  const { values, addressByIndex, budget, sourceLng } = args;
  refuseAMismatchedMap(values, addressByIndex);
  const calls: PlannedCall[] = [];
  const tooLargeToSend: number[] = [];
  const open = new OpenCall(budget);

  const closeOpenCall = (): void => {
    const call = open.close();
    if (call) calls.push(call);
  };

  const placeNextFit = (piece: PlannedValue): boolean => {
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

  const placeParts = (textMapIndex: number, value: TranslatableValue): void => {
    const parts = cutValue(value, sourceLng, budget.maxCharacters);
    if (!parts || !parts.every(fitsAlone)) {
      tooLargeToSend.push(textMapIndex);
      return;
    }
    for (const [partIndex, part] of parts.entries()) {
      placeNextFit({ textMapIndex, partIndex, partCount: parts.length, value: part });
    }
  };

  const takeWholeLeaf = (members: readonly Member[]): boolean => {
    if (!open.fits(members.map((member) => member.value))) return false;
    for (const member of members) open.take(whole(member.index, member.value));
    return true;
  };

  for (const leaf of leavesOf(addressByIndex)) {
    const members = membersOf(leaf, values);
    if (members.length === 0) continue;
    if (takeWholeLeaf(members)) continue;

    closeOpenCall();
    if (takeWholeLeaf(members)) continue;

    for (const { index, value } of members) {
      if (!placeNextFit(whole(index, value))) placeParts(index, value);
    }
  }

  closeOpenCall();
  return { calls, tooLargeToSend };
}
