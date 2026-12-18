import type {
  LeafVerdict,
  TreeNode,
  UnlinkedList,
} from "../../../../types/wire/DocumentTranslationState";
import type { LeafAddress } from "../../../../types/wire/primitives";
import type { LocalePick } from "../../../entities/translation/index";

export type Common = {
  localeLabel: string;
  sourceLabel: string;
  tree: readonly TreeNode[];
  excluded: readonly string[];
};

export type PickingFields = Common & {
  mode: "pick";
  verdicts: Readonly<Record<LeafAddress, LeafVerdict>>;
  missingRows: readonly LeafAddress[];
  unlinkedLists: readonly UnlinkedList[];
  pick: LocalePick;
  onPick: ((pick: LocalePick) => void) | null;
};

export type WholeDocumentFields = Common & { mode: "whole" };
