import { describe, expect, it } from "vitest";

import { buildBreadcrumbs } from "../src/lib/breadcrumbs";
import { createTranslate, fieldLabelOf, humanize, rowLabelOf } from "../src/lib/labels";
import { resolveRowChain } from "../src/lib/resolveRowChain";
import { blocksMap, documentFields, getBlockType } from "./fixtures";

const levels = resolveRowChain({
  blocksMap,
  fields: documentFields,
  getBlockType,
  permissions: true,
  rowPath: "layout.0.items.2.callouts.0",
}).levels;

const translate = createTranslate({ language: "de", fallbackLanguage: "en" });

describe("labels", () => {
  it("translates every Payload label shape", () => {
    expect(translate("Plain")).toBe("Plain");
    expect(translate({ en: "Callout", de: "Hinweis" })).toBe("Hinweis");
    expect(createTranslate({ language: "fr" })({ en: "Callout", de: "Hinweis" })).toBe("Callout");
    expect(translate(({ t }: { t?: unknown }) => (t ? "with t" : "fn"))).toBe("fn");
    expect(translate(false)).toBe("");
  });

  it("humanizes names", () => {
    expect(humanize("deepNest")).toBe("Deep Nest");
    expect(humanize("call_to-action")).toBe("Call to action");
  });

  it("names rows like Payload's row header, plus a title when there is one", () => {
    const values: Record<string, string> = {
      "layout.0.blockName": "Landing hero",
      "layout.0.items.2.label": "  Pricing  ",
    };
    const getValue = (path: string) => values[path];
    const [deepNest, item, callout] = levels;
    if (!(deepNest && item && callout)) {
      throw new Error("chain");
    }
    expect(rowLabelOf(deepNest, translate, getValue)).toEqual({
      label: "Deep Nest 01",
      title: "Landing hero",
    });
    expect(rowLabelOf(item, translate, getValue)).toEqual({ label: "Item 03", title: "Pricing" });
    expect(rowLabelOf(callout, translate, getValue)).toEqual({ label: "Hinweis 01" });
    expect(fieldLabelOf(item, translate)).toBe("Items");
  });
});

describe("buildBreadcrumbs", () => {
  const crumbLevels = [
    { rowPath: "layout.0", fieldLabel: "Layout", rowLabel: "Deep Nest 01" },
    { rowPath: "layout.0.items.2", fieldLabel: "Items", rowLabel: "Item 03" },
    { rowPath: "layout.0.items.2.callouts.0", fieldLabel: "Callouts", rowLabel: "Callout 01" },
  ];

  it("leads from the document to the open panel, and says how many panels each crumb keeps open", () => {
    const crumbs = buildBreadcrumbs({ documentTitle: "Home", levels: crumbLevels });
    expect(crumbs.map(({ current, keep, label }) => ({ current, keep, label }))).toEqual([
      { label: "Home", keep: 0, current: false },
      { label: "Layout", keep: 0, current: false },
      { label: "Deep Nest 01", keep: 1, current: false },
      { label: "Items", keep: 1, current: false },
      { label: "Item 03", keep: 2, current: false },
      { label: "Callouts", keep: 2, current: false },
      { label: "Callout 01", keep: 3, current: true },
    ]);
  });

  it("stops at the panel's own depth", () => {
    const crumbs = buildBreadcrumbs({ documentTitle: "Home", levels: crumbLevels, depth: 0 });
    expect(crumbs.map((crumb) => crumb.label)).toEqual(["Home", "Layout", "Deep Nest 01"]);
    expect(crumbs.at(-1)?.current).toBe(true);
  });
});

describe("buildBreadcrumbs hints and levels", () => {
  it("hints only the block type, never Payload field types or array item labels", () => {
    const crumbs = buildBreadcrumbs({
      documentTitle: "Home",
      levels: [
        {
          rowPath: "s.0",
          fieldLabel: "Sections",
          rowLabel: "Why editors like it",
          rowHint: "Features",
        },
        { rowPath: "s.0.i.1", fieldLabel: "Items", rowLabel: "Stacked panels" },
      ],
    });
    expect(crumbs.map((crumb) => [crumb.label, crumb.level, crumb.hint])).toEqual([
      ["Home", 0, undefined],
      ["Sections", 1, undefined],
      ["Why editors like it", 2, "Features"],
      ["Items", 3, undefined],
      ["Stacked panels", 4, undefined],
    ]);
  });

  it("drops the block type when the row label already says it", () => {
    const crumbs = buildBreadcrumbs({
      documentTitle: "Home",
      levels: [
        { rowPath: "s.0", fieldLabel: "Sections", rowLabel: "Features 03", rowHint: "Features" },
      ],
    });
    expect(crumbs.at(-1)?.hint).toBeUndefined();
  });
});
