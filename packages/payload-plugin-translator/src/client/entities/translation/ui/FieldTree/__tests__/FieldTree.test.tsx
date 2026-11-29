// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type {
  LeafVerdict,
  TreeNode,
} from "../../../../../../types/wire/DocumentTranslationState.js";
import { FieldTree } from "../FieldTree.js";

const CHANGED = "The source changed since the translation";
const EMPTY = "The last translation came back empty";
const ADDED = "Not in the last translation — added later, or empty then";

const leaf = (label: string, address: string): TreeNode => ({
  kind: "leaf",
  label,
  address,
  required: false,
});

const TREE: readonly TreeNode[] = [
  leaf("Title", "title"),
  leaf("Summary", "summary"),
  {
    kind: "group",
    label: "Meta",
    children: [leaf("Description", "meta.description"), leaf("Keywords", "meta.keywords")],
  },
  { kind: "whole-list", label: "Sections", addresses: ["s.1", "s.2", "s.3", "s.4"] },
];

const ALL_CURRENT: Record<string, LeafVerdict> = {
  title: "current",
  summary: "current",
  "meta.description": "current",
  "meta.keywords": "current",
  "s.1": "current",
  "s.2": "current",
  "s.3": "current",
  "s.4": "current",
};

function showTree(verdicts: Record<string, LeafVerdict>) {
  return render(
    <FieldTree
      mode="pick"
      tree={TREE}
      excluded={[]}
      localeLabel="Deutsch"
      sourceLabel="English"
      selection={new Set()}
      verdicts={verdicts}
      disabled={false}
      onToggle={() => undefined}
    />
  );
}

const itemOf = (label: string) => {
  const item = screen.getByText(label).closest("li");
  if (!item) throw new Error(`no item for ${label}`);
  return item;
};

afterEach(cleanup);

describe("a picked tree names why a field is ticked", () => {
  it("names why a drifted field is behind", () => {
    showTree({ ...ALL_CURRENT, title: "drifted" });

    const tag = within(itemOf("Title")).getByRole("img", { name: CHANGED });
    expect(tag.textContent).toBe("Changed");
    expect(tag.getAttribute("title")).toBe(CHANGED);
  });

  it("names why a field that came back empty is ticked", () => {
    showTree({ ...ALL_CURRENT, summary: "unanswered" });

    const tag = within(itemOf("Summary")).getByRole("img", { name: EMPTY });
    expect(tag.textContent?.replace(/\s+/gu, " ").trim()).toBe("! Empty");
    expect(tag.getAttribute("title")).toBe(EMPTY);
  });

  it("names why a field the last translation did not cover is ticked", () => {
    showTree({ ...ALL_CURRENT, "meta.keywords": "unrecorded" });

    const tag = within(itemOf("Keywords")).getByRole("img", { name: ADDED });
    expect(tag.textContent).toBe("New");
    expect(tag.getAttribute("title")).toBe(ADDED);
  });

  it("names nothing on a current field, and nothing on a group", () => {
    showTree({ ...ALL_CURRENT, "meta.keywords": "drifted" });

    expect(within(itemOf("Title")).queryByRole("img")).toBeNull();
    expect(within(itemOf("Description")).queryByRole("img")).toBeNull();
    const groupRow = screen.getByText("Meta").parentElement;
    if (!groupRow) throw new Error("no group row");
    expect(within(groupRow).queryByRole("img")).toBeNull();
  });

  it("names nothing on a field with no verdict, as in a locale written by hand", () => {
    showTree({});

    expect(screen.queryAllByRole("img")).toEqual([]);
  });
});

describe("the tree's legend", () => {
  it("explains the tags once when any field carries one", () => {
    showTree({ ...ALL_CURRENT, title: "drifted", summary: "unanswered" });

    expect(screen.getAllByRole("button", { name: "What the tags mean" })).toHaveLength(1);
  });

  it("explains the tags nowhere when every field is current", () => {
    showTree(ALL_CURRENT);

    expect(screen.queryByRole("button", { name: "What the tags mean" })).toBeNull();
  });
});

describe("a list localized as a whole", () => {
  it("carries the summary of its fields' tags on the whole list", () => {
    showTree({ ...ALL_CURRENT, "s.1": "drifted", "s.2": "drifted", "s.4": "unrecorded" });

    const list = within(itemOf("Sections"));
    expect(list.getByRole("img", { name: `2 fields — ${CHANGED}` }).textContent).toBe("2 Changed");
    expect(list.getByRole("img", { name: `1 field — ${ADDED}` }).textContent).toBe("1 New");
    expect(list.queryByRole("img", { name: new RegExp(EMPTY, "u") })).toBeNull();
  });
});
