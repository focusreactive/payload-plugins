import type {
  LeafVerdict,
  TreeNode,
  UnlinkedList,
} from "../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress } from "../../../../types/wire/primitives.js";
import type { LocalePick } from "../../../entities/translation/index.js";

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
