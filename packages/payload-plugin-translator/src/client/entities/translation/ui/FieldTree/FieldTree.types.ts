import type {
  LeafVerdict,
  TreeNode,
  UnlinkedList,
} from "../../../../../types/wire/DocumentTranslationState";
import type { LeafAddress } from "../../../../../types/wire/primitives";
import type { ListAnswer, ListAnswers } from "../../model/DocumentEnqueue.types";
import type { FieldSelection } from "../../model/FieldSelection.types";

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
  sourceLabel: string;
  list: string;
  addedWhole: string;
};
