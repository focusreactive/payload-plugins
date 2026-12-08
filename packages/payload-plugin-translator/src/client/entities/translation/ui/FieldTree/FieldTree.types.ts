import type {
  LeafVerdict,
  TreeNode,
  UnlinkedList,
} from "../../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress } from "../../../../../types/wire/primitives.js";
import type { ListAnswer, ListAnswers } from "../../model/DocumentEnqueue.types.js";
import type { FieldSelection } from "../../model/FieldSelection.types.js";

export type ListAnswering = {
  unlinked: readonly UnlinkedList[];
  answers: Readonly<ListAnswers>;
  onAnswer: (list: LeafAddress, answer: ListAnswer) => void;
};

export type Picking = {
  selection: FieldSelection;
  verdicts: Readonly<Record<LeafAddress, LeafVerdict>>;
  onToggle: (node: TreeNode) => void;
  disabled: boolean;
  locked: ReadonlySet<LeafAddress>;
  addedWhole: ReadonlySet<LeafAddress>;
  takenWhole: ReadonlySet<LeafAddress>;
  lists: ListAnswering;
};

export type Hints = {
  localeLabel: string;
  list: string;
  addedWhole: string;
  unlinked: string;
  answered: (answer: ListAnswer, list: UnlinkedList) => string;
};
