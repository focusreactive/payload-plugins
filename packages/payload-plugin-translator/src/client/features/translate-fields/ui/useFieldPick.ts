import { useState } from "react";

import type { TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress } from "../../../../types/wire/primitives.js";
import {
  type ListAnswer,
  type ListAnswers,
  initialSelection,
  listAnswersFor,
  lockedAddresses,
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
  startBlocked,
}: PickingFields) {
  const lists = unlinkedLists.map(({ address }) => address);
  const wholes = [...missingRows, ...lists];
  const withWholes = (picked: ReadonlySet<LeafAddress>) => {
    return withWholeParts(picked, tree, wholes);
  };
  const [selection, setSelection] = useState(() => withWholes(initialSelection(tree, verdicts)));
  const [answers, setAnswers] = useState<Readonly<ListAnswers>>({});

  const { toSend, unanswered } = listAnswersFor(selection, tree, lists, answers);
  return {
    answersToSend: toSend,
    picked: selectedInTreeOrder(tree, selection),
    unanswered,
    picking: {
      selection,
      verdicts,
      disabled: startBlocked,
      locked: lockedAddresses(selection, tree, wholes),
      addedWhole: lockedAddresses(selection, tree, missingRows),
      lists: {
        unlinked: unlinkedLists,
        answers,
        onAnswer: (list: LeafAddress, answer: ListAnswer) => {
          setAnswers((current) => ({ ...current, [list]: answer }));
        },
      },
      onToggle: (node: TreeNode) => {
        setSelection((current) => withWholes(toggleNode(node, current)));
      },
    },
  };
}
