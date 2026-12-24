// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { LeafVerdict, TreeNode } from "../../../../../../types/wire/DocumentTranslationState";
import { hintOf } from "../../../../../shared/ui/Hint/__tests__/hint.fixture";
import { FieldTree } from "../FieldTree";

const CHANGED = "The source changed since the translation";
const EMPTY = "The last translation came back empty";
const ADDED = "Added after the translation, or was empty then";

const leaf = (label: string, address: string): TreeNode => {
  return {
    kind: "leaf",
    label,
    address,
    required: false,
  };
};

const TREE: readonly TreeNode[] = [
  leaf("Title", "title"),
  leaf("Summary", "summary"),
  {
    kind: "group",
    label: "Meta",
    address: "meta",
    children: [leaf("Description", "meta.description"), leaf("Keywords", "meta.keywords")],
  },
  {
    kind: "own-rows",
    label: "Sections",
    address: "s",
    children: [
      {
        kind: "group",
        label: "Hero 1",
        address: "s.1",
        children: [leaf("Heading", "s.1.heading"), leaf("Lead", "s.1.lead")],
      },
    ],
  },
];

const ALL_CURRENT: Record<string, LeafVerdict> = {
  title: "current",
  summary: "current",
  "meta.description": "current",
  "meta.keywords": "current",
  "s.1.heading": "current",
  "s.1.lead": "current",
};

type Locks = {
  locked?: ReadonlySet<string>;
  addedWhole?: ReadonlySet<string>;
  takenWhole?: ReadonlySet<string>;
  tree?: readonly TreeNode[];
};

function showTree(verdicts: Record<string, LeafVerdict>, locks: Locks = {}) {
  return render(
    <FieldTree
      mode="pick"
      tree={locks.tree ?? TREE}
      excluded={[]}
      localeLabel="Deutsch"
      sourceLabel="English"
      picking={{
        selection: new Set(),
        verdicts,
        disabled: false,
        locked: locks.locked ?? new Set(),
        addedWhole: locks.addedWhole ?? new Set(),
        takenWhole: locks.takenWhole ?? new Set(),
        lists: { unlinked: [], answers: {}, onAnswer: () => undefined },
        onToggle: () => undefined,
      }}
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
  it("names why a drifted field is behind", async () => {
    showTree({ ...ALL_CURRENT, title: "drifted" });

    const tag = within(itemOf("Title")).getByRole("img", { name: CHANGED });
    expect(tag.textContent).toBe("Changed");
    expect(await hintOf(tag)).toBe(CHANGED);
  });

  it("names why a field that came back empty is ticked", async () => {
    showTree({ ...ALL_CURRENT, summary: "unanswered" });

    const tag = within(itemOf("Summary")).getByRole("img", { name: EMPTY });
    expect(tag.textContent).toBe("! Empty");
    expect(await hintOf(tag)).toBe(EMPTY);
  });

  it("names why a field the last translation did not cover is ticked", async () => {
    showTree({ ...ALL_CURRENT, "meta.keywords": "unrecorded" });

    const tag = within(itemOf("Keywords")).getByRole("img", { name: ADDED });
    expect(tag.textContent).toBe("New");
    expect(await hintOf(tag)).toBe(ADDED);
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

describe("the tree's tags", () => {
  it("leaves explaining the tags to the panel, even when fields carry them", () => {
    showTree({ ...ALL_CURRENT, title: "drifted", summary: "unanswered" });

    expect(screen.getAllByRole("img").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "What the tags mean" })).toBeNull();
    expect(screen.queryByText("Why fields are tagged")).toBeNull();
  });
});

describe("a list whose rows are the locale's own", () => {
  it("offers each of its fields alone, each with its own tag, and says once whose blocks they are", () => {
    showTree({ ...ALL_CURRENT, "s.1.lead": "drifted" });

    expect(screen.getByRole("checkbox", { name: "Heading" })).toBeTruthy();
    expect(within(itemOf("Lead")).getByRole("img", { name: CHANGED })).toBeTruthy();
    expect(within(itemOf("Heading")).queryByRole("img")).toBeNull();
    expect(screen.getAllByText("own Deutsch blocks")).toHaveLength(1);
    expect(screen.queryByText("·", { exact: false })).toBeNull();
    expect(screen.queryByText("match", { exact: false })).toBeNull();
    expect(screen.queryByText("translated as a whole", { exact: false })).toBeNull();
  });
});

const MISSING_BLOCK: readonly TreeNode[] = [
  leaf("Title", "title"),
  {
    kind: "own-rows",
    label: "Sections",
    address: "s",
    children: [
      {
        kind: "group",
        label: "Hero 1",
        address: "s.1",
        children: [
          leaf("Heading", "s.1.heading"),
          {
            kind: "group",
            label: "Points",
            address: "s.1.points",
            children: [
              {
                kind: "group",
                label: "Point 1",
                address: "s.1.points.p1",
                children: [leaf("Text", "s.1.points.p1.text")],
              },
            ],
          },
        ],
      },
    ],
  },
];

describe("a block the locale is missing", () => {
  it("is dropped only as a whole: its fields and its inner groups are disabled, the block is not", () => {
    showTree(
      { title: "current", "s.1.heading": "unrecorded", "s.1.points.p1.text": "unrecorded" },
      {
        tree: MISSING_BLOCK,
        locked: new Set(["s.1.heading", "s.1.points.p1.text"]),
        addedWhole: new Set(["s.1"]),
        takenWhole: new Set(["s.1"]),
      }
    );

    const box = (name: string) => screen.getByRole("checkbox", { name }) as HTMLInputElement;
    expect([box("Heading").disabled, box("Text").disabled]).toEqual([true, true]);
    expect([box("Points").disabled, box("Point 1").disabled]).toEqual([true, true]);
    expect([box("Hero 1").disabled, box("Sections").disabled]).toEqual([false, false]);
  });

  it("says once, on the block, that it is added whole", () => {
    showTree(
      { title: "current", "s.1.heading": "unrecorded", "s.1.points.p1.text": "unrecorded" },
      {
        tree: MISSING_BLOCK,
        locked: new Set(["s.1.heading", "s.1.points.p1.text"]),
        addedWhole: new Set(["s.1"]),
        takenWhole: new Set(["s.1"]),
      }
    );

    expect(screen.getAllByText("added whole")).toHaveLength(1);
    expect(screen.queryByText("·", { exact: false })).toBeNull();
    const block = screen.getByRole("checkbox", { name: "Hero 1" }).closest("label")?.parentElement;
    expect(block?.textContent).toContain("added whole");
  });
});
