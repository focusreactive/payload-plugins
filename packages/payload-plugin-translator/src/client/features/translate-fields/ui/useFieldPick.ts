import type { TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress } from "../../../../types/wire/primitives.js";
import {
  type ListAnswer,
  listAnswersFor,
  lockedAddresses,
  reachedNodes,
  selectedInTreeOrder,
  toggleNode,
  withWholeParts,
} from "../../../entities/translation/index.js";
import type { PickingFields } from "./TranslateFields.types.js";

export function useFieldPick({
  tree,
  verdicts,
  missingRows,
  unlinkedLists,
  pick,
  onPick,
}: PickingFields) {
  const lists = unlinkedLists.map(({ address }) => address);
  const wholes = [...missingRows, ...lists];
  const { selection, answers } = pick;

  return {
    picked: selectedInTreeOrder(tree, selection),
    unanswered: listAnswersFor(selection, tree, lists, answers).unanswered,
    picking: {
      selection,
      verdicts,
      disabled: onPick === null,
      locked: lockedAddresses(selection, tree, wholes),
      addedWhole: new Set(reachedNodes(selection, tree, missingRows)),
      takenWhole: new Set(reachedNodes(selection, tree, wholes)),
      lists: {
        unlinked: unlinkedLists,
        answers,
        onAnswer: (list: LeafAddress, answer: ListAnswer) => {
          onPick?.({ selection, answers: { ...answers, [list]: answer } });
        },
      },
      onToggle: (node: TreeNode) => {
        onPick?.({ selection: withWholeParts(toggleNode(node, selection), tree, wholes), answers });
      },
    },
  };
}
