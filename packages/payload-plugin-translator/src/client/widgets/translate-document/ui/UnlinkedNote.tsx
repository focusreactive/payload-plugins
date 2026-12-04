"use client";

import type { TreeNode, UnlinkedList } from "../../../../types/wire/DocumentTranslationState.js";
import { labelAt } from "../../../entities/translation/index.js";

import styles from "./styles.module.scss";

type UnlinkedNoteProps = {
  lists: readonly UnlinkedList[];
  tree: readonly TreeNode[];
};

export function UnlinkedNote({ lists, tree }: UnlinkedNoteProps) {
  if (lists.length === 0) return null;
  return (
    <span className={styles.unlinked}>
      {lists.map(({ address }) => labelAt(tree, address)).join(", ")}: blocks without links —
      skipped; choose in the fields
    </span>
  );
}
