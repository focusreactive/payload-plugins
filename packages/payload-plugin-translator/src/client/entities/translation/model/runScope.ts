import type { TreeNode } from "../../../../types/wire/DocumentTranslationState";
import type { ListAnswers } from "./DocumentEnqueue.types";
import { selectedInTreeOrder } from "./fieldSelection";
import type { FieldSelection } from "./FieldSelection.types";
import { allAddresses } from "./fieldTree";
import type { RunScope } from "./RunPlan.types";

type ScopeChoice = {
  readonly selection: FieldSelection;
  readonly staleDefault: FieldSelection | null;
  readonly tree: readonly TreeNode[];
  readonly answers: Readonly<ListAnswers>;
};

const sameSelection = (a: FieldSelection, b: FieldSelection): boolean => {
  return a.size === b.size && [...a].every((address) => b.has(address));
};

export function runScopeOf({ selection, staleDefault, tree, answers }: ScopeChoice): RunScope {
  const addresses = selectedInTreeOrder(tree, selection);
  if (addresses.length === allAddresses(tree).length) return { kind: "whole", answers };
  if (staleDefault !== null && sameSelection(selection, staleDefault)) {
    return { kind: "behind", answers };
  }
  return { kind: "leaves", addresses, answers };
}
