import type { ReactNode } from "react";

import type {
  LeafVerdict,
  TreeNode,
  UnlinkedList,
} from "../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress, LocaleCode } from "../../../../types/wire/primitives.js";
import type { DocumentAddress } from "../../../entities/translation/index.js";

export type Common = {
  document: DocumentAddress;
  locale: LocaleCode;
  localeLabel: string;
  sourceLabel: string;
  tree: readonly TreeNode[];
  excluded: readonly string[];
  startBlocked: boolean;
  /** The locale's arrow menu, glued to the translate button under the tree. */
  menu?: ReactNode;
};

export type PickingFields = Common & {
  mode: "pick";
  verdicts: Readonly<Record<LeafAddress, LeafVerdict>>;
  missingRows: readonly LeafAddress[];
  unlinkedLists: readonly UnlinkedList[];
};

export type WholeDocumentFields = Common & { mode: "whole" };
