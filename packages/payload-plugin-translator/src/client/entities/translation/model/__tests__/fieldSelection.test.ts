import { describe, expect, it } from "vitest";

import type { TreeNode } from "../../../../../types/wire/DocumentTranslationState.js";
import {
  checkStateOf,
  initialSelection,
  selectedInTreeOrder,
  toggleNode,
} from "../fieldSelection.js";
import { addressesOf, filterTree, labelAt } from "../fieldTree.js";
import { lockedAddresses, reachedNodes, withWholeParts } from "../wholeParts.js";

const title: TreeNode = { kind: "leaf", label: "Title", address: "title", required: true };
const summary: TreeNode = { kind: "leaf", label: "Summary", address: "summary", required: false };
const heading: TreeNode = {
  kind: "leaf",
  label: "Heading",
  address: "s.b1.heading",
  required: false,
};
const lead: TreeNode = { kind: "leaf", label: "Lead", address: "s.b1.lead", required: false };
const hero: TreeNode = { kind: "group", label: "Hero", address: "s.b1", children: [heading, lead] };
const sections: TreeNode = { kind: "group", label: "Sections", address: "s", children: [hero] };
const leafAt = (address: string): TreeNode => {
  return {
    kind: "leaf",
    label: address,
    address,
    required: false,
  };
};
const noteText = (row: string): TreeNode => {
  return {
    kind: "leaf",
    label: "Text",
    address: `side.${row}.text`,
    required: false,
  };
};
const note1: TreeNode = {
  kind: "group",
  label: "Note 1",
  address: "side.s1",
  children: [noteText("s1")],
};
const note2: TreeNode = {
  kind: "group",
  label: "Note 2",
  address: "side.s2",
  children: [noteText("s2")],
};
const sidebar: TreeNode = {
  kind: "own-rows",
  label: "Sidebar",
  address: "side",
  children: [note1, note2],
};
const TREE: readonly TreeNode[] = [title, summary, sections, sidebar];

const set = (...addresses: string[]) => {
  return new Set(addresses);
};
const none = set();

describe("the leaves a node stands for", () => {
  it("is every leaf below a group, and below a list of the locale's own rows", () => {
    expect(addressesOf(sections)).toEqual(["s.b1.heading", "s.b1.lead"]);
    expect(addressesOf(sidebar)).toEqual(["side.s1.text", "side.s2.text"]);
    expect(addressesOf(title)).toEqual(["title"]);
  });
});

describe("the first selection of a tracked locale", () => {
  it("picks every leaf that is not current, and no other", () => {
    const selection = initialSelection(TREE, {
      title: "current",
      summary: "drifted",
      "s.b1.heading": "unanswered",
      "s.b1.lead": "current",
    });
    expect(selectedInTreeOrder(TREE, selection)).toEqual(["summary", "s.b1.heading"]);
  });

  it("picks only the leaves behind inside a list of the locale's own rows", () => {
    const selection = initialSelection(TREE, { "side.s2.text": "unrecorded" });
    expect(selectedInTreeOrder(TREE, selection)).toEqual(["side.s2.text"]);
  });

  it("treats a leaf with no verdict as current", () => {
    expect(initialSelection(TREE, {}).size).toBe(0);
  });
});

describe("a node's checkbox", () => {
  it("is checked, unchecked or mixed by its leaves", () => {
    expect(checkStateOf(hero, set("s.b1.heading", "s.b1.lead"))).toBe("checked");
    expect(checkStateOf(hero, none)).toBe("unchecked");
    expect(checkStateOf(hero, set("s.b1.lead"))).toBe("mixed");
    expect(checkStateOf(sections, set("s.b1.lead"))).toBe("mixed");
  });

  it("selects every leaf below a node that is not fully checked", () => {
    expect(toggleNode(hero, set("s.b1.lead"))).toEqual(set("s.b1.lead", "s.b1.heading"));
    expect(toggleNode(sections, none)).toEqual(set("s.b1.heading", "s.b1.lead"));
  });

  it("clears every leaf below a fully checked node", () => {
    expect(toggleNode(hero, set("s.b1.heading", "s.b1.lead", "title"))).toEqual(set("title"));
  });

  it("toggles one leaf of a list of the locale's own rows alone, and the list in whole", () => {
    const one = toggleNode(noteText("s1"), none);
    expect(one).toEqual(set("side.s1.text"));
    expect(checkStateOf(sidebar, one)).toBe("mixed");
    expect(toggleNode(sidebar, one)).toEqual(set("side.s1.text", "side.s2.text"));
  });
});

describe("the field filter", () => {
  it("keeps a matching leaf with its ancestors only", () => {
    expect(filterTree(TREE, "lea")).toEqual([
      { ...sections, children: [{ ...hero, children: [lead] }] },
    ]);
  });

  it("keeps a whole group whose label matches", () => {
    expect(filterTree(TREE, "hero")).toEqual([{ ...sections, children: [hero] }]);
  });

  it("ignores case and surrounding space, and keeps everything for an empty query", () => {
    expect(filterTree(TREE, "  SIDEBAR ")).toEqual([sidebar]);
    expect(filterTree(TREE, "note 2")).toEqual([{ ...sidebar, children: [note2] }]);
    expect(filterTree(TREE, "")).toEqual(TREE);
  });
});

describe("a source row the locale is missing", () => {
  const missing = ["s.b1"];

  it("is selected whole when one of its leaves is picked", () => {
    const picked = withWholeParts(new Set(["s.b1.heading"]), TREE, missing);

    expect([...picked].sort()).toEqual(["s.b1.heading", "s.b1.lead"]);
  });

  it("locks its leaves while it is selected", () => {
    const picked = withWholeParts(new Set(["s.b1.heading"]), TREE, missing);

    expect([...lockedAddresses(picked, TREE, missing)].sort()).toEqual([
      "s.b1.heading",
      "s.b1.lead",
    ]);
  });

  it("locks nothing while none of its leaves is picked", () => {
    expect([...lockedAddresses(new Set(["title"]), TREE, missing)]).toEqual([]);
  });

  it("touches only the missing row's own leaves, not a row whose id begins the same", () => {
    const rows: TreeNode[] = [leafAt("s.b1.heading"), leafAt("s.b10.heading")];

    expect([...withWholeParts(new Set(["s.b10.heading"]), rows, missing)]).toEqual([
      "s.b10.heading",
    ]);
    expect([...lockedAddresses(new Set(["s.b10.heading"]), rows, missing)]).toEqual([]);
  });
});

describe("a list with no links, once picked, is taken whole", () => {
  it("picks and locks every leaf of the list when one is picked", () => {
    const picked = withWholeParts(new Set(["side.s1.text"]), TREE, ["side"]);

    expect([...picked].sort()).toEqual(["side.s1.text", "side.s2.text"]);
    expect([...lockedAddresses(picked, TREE, ["side"])].sort()).toEqual([
      "side.s1.text",
      "side.s2.text",
    ]);
  });
});

describe("the lists with no links a pick reaches", () => {
  it("names a list once any leaf under it is picked", () => {
    expect(reachedNodes(new Set(["s.b1.lead", "title"]), TREE, ["s", "side"])).toEqual(["s"]);
  });

  it("names none when no leaf under them is picked", () => {
    expect(reachedNodes(new Set(["title"]), TREE, ["s"])).toEqual([]);
  });

  it("does not take a list whose address only begins the same", () => {
    expect(reachedNodes(new Set(["sx.b1.lead"]), TREE, ["s"])).toEqual([]);
  });

  it("names none the tree does not hold, whatever the addresses spell", () => {
    const flat = [leafAt("s.b1.lead")];

    expect(reachedNodes(new Set(["s.b1.lead"]), flat, ["s"])).toEqual([]);
  });
});

describe("a node's label by its address", () => {
  it("finds a list, a row or a leaf at any depth", () => {
    expect(labelAt(TREE, "s")).toBe("Sections");
    expect(labelAt(TREE, "s.b1")).toBe("Hero");
    expect(labelAt(TREE, "s.b1.lead")).toBe("Lead");
    expect(labelAt(TREE, "side")).toBe("Sidebar");
    expect(labelAt(TREE, "side.s2")).toBe("Note 2");
  });

  it("answers the address itself when the tree has no node there", () => {
    expect(labelAt(TREE, "gone")).toBe("gone");
  });
});
