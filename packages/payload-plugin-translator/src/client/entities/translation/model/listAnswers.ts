import type { TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress } from "../../../../types/wire/primitives.js";
import type { ListAnswer, ListAnswers } from "./DocumentEnqueue.types.js";
import { reachedNodes } from "./fieldSelection.js";
import type { FieldSelection } from "./FieldSelection.types.js";

export function listAnswersFor(
  selection: FieldSelection,
  tree: readonly TreeNode[],
  lists: readonly LeafAddress[],
  answers: Readonly<ListAnswers>
): { toSend: ListAnswers; unanswered: boolean } {
  const reached = reachedNodes(selection, tree, lists);
  const toSend: ListAnswers = Object.fromEntries(
    reached.flatMap((list): [LeafAddress, ListAnswer][] => {
      const answer = answers[list];
      return answer === undefined ? [] : [[list, answer]];
    })
  );
  return { toSend, unanswered: reached.some((list) => answers[list] === undefined) };
}
