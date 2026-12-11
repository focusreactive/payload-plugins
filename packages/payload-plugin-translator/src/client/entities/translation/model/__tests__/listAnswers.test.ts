import { describe, expect, it } from "vitest";

import type { TreeNode } from "../../../../../types/wire/DocumentTranslationState.js";
import { listAnswersFor } from "../listAnswers.js";

const text = (row: string): TreeNode => {
  return { kind: "leaf", label: "Text", address: `side.${row}.text`, required: false };
};
const sidebar: TreeNode = {
  kind: "own-rows",
  label: "Sidebar",
  address: "side",
  children: [{ kind: "group", label: "Note", address: "side.s1", children: [text("s1")] }],
};
const title: TreeNode = { kind: "leaf", label: "Title", address: "title", required: false };
const TREE: readonly TreeNode[] = [title, sidebar];

describe("the answers about lists with no links that a run sends", () => {
  it("sends the answer of a list the pick reaches", () => {
    const answers = listAnswersFor(new Set(["side.s1.text"]), TREE, ["side"], { side: "replace" });

    expect(answers).toEqual({ toSend: { side: "replace" }, unanswered: false });
  });

  it("drops the answer of a list the pick no longer reaches", () => {
    const answers = listAnswersFor(new Set(["title"]), TREE, ["side"], { side: "append" });

    expect(answers).toEqual({ toSend: {}, unanswered: false });
  });

  it("is unanswered while a reached list has no answer", () => {
    const answers = listAnswersFor(new Set(["side.s1.text"]), TREE, ["side"], {});

    expect(answers).toEqual({ toSend: {}, unanswered: true });
  });
});
