import { describe, expect, it } from "vitest";

import type { VeIdentity } from "../../src/shared/shared";

import { toStegaPayload } from "../../src/shared/shared";
import {
  comparableText,
  edgesLeftIn,
  edgesOfAnEditIn,
  leadingOfTheValueEditedIn,
  markedValueOf,
  shownTextOf,
  showsTheWholeValue,
  templateEdgesOf,
  valueIn,
  valueShownIn,
} from "../../src/shared/shownValue";
import { withMarker, withoutMarker } from "../../src/shared/stegaText";

const NO_EDGES = { after: "", before: "" };

const title: VeIdentity = {
  collectionSlug: "pages",
  docId: "1",
  kind: "collection",
  path: "title",
};

const marked = (value: string, leading = 0): string =>
  withMarker(value, toStegaPayload(title, { leadingWhitespace: leading }));

const renderedIn = (before: string, original: string, after: string): string =>
  `${before}${original}${after}`;

describe("the shown value of a marked text", () => {
  it("takes the whitespace the template puts before and after the marked value as its edges", () => {
    const original = renderedIn("\n    ", marked("Hello"), "\n  ");
    const shown = withoutMarker(original);

    expect(templateEdgesOf(shown, original)).toEqual({ after: "\n  ", before: "\n    " });
    expect(valueShownIn(original)).toBe("Hello");
  });

  it("keeps the leading whitespace the marker says the value itself starts with", () => {
    const original = renderedIn("\n  ", marked("  Indented", 2), "");
    const shown = withoutMarker(original);

    expect(templateEdgesOf(shown, original)).toEqual({ after: "", before: "\n  " });
    expect(valueShownIn(original)).toBe("  Indented");
  });

  it("counts the leading whitespace of the value an edit left in place of the marker", () => {
    const original = renderedIn(" ", marked("Value"), "");

    expect(templateEdgesOf("    Value", original, 3)).toEqual({ after: "", before: " " });
  });

  it("takes no trailing edge that would reach into the leading one", () => {
    const original = renderedIn("    ", marked("Emptied"), "  ");

    expect(templateEdgesOf("    ", original)).toEqual({ after: "", before: "    " });
    expect(templateEdgesOf("    Kept  ", original)).toEqual({ after: "  ", before: "    " });
  });

  it("takes the trailing whitespace of an unmarked text as its trailing edge", () => {
    expect(templateEdgesOf("Plain  ", "Plain  ")).toEqual({ after: "  ", before: "" });
    expect(templateEdgesOf("  Plain", "  Plain")).toEqual({ after: "", before: "  " });
  });

  it("strips only the part of the edges an edit left of the text", () => {
    const edges = { after: "\n  ", before: "\n    " };

    expect(edgesLeftIn("  Typed ", edges)).toEqual({ after: " ", before: "  " });
    expect(valueIn("  Typed ", edges)).toBe("Typed");
    expect(valueIn("\n    Typed\n  ", edges)).toBe("Typed");
    expect(valueIn("   ", { after: "  ", before: "  " })).toBe("");
    expect(valueIn("  Typed  ", NO_EDGES)).toBe("  Typed  ");
  });

  it("writes a value back between the edges", () => {
    expect(shownTextOf("Typed", { after: "\n", before: "\n  " })).toBe("\n  Typed\n");
    expect(shownTextOf("Typed", NO_EDGES)).toBe("Typed");
  });

  it("keeps the edges out of an edit only of a text that shares its element", () => {
    const edges = { after: " ", before: "\n  " };
    const alone = document.createElement("p");
    const shared = document.createElement("p");
    shared.append("Text", document.createElement("span"));

    expect(edgesOfAnEditIn(edges, alone)).toEqual({
      aroundTheValue: edges,
      indentedBy: "\n  ",
      outside: NO_EDGES,
    });
    expect(edgesOfAnEditIn(edges, shared)).toEqual({
      aroundTheValue: edges,
      indentedBy: "",
      outside: edges,
    });
  });

  it("counts the leading whitespace of an edited value after the indent of the template", () => {
    expect(leadingOfTheValueEditedIn("\n    Typed", "\n  ")).toBe(2);
    expect(leadingOfTheValueEditedIn(" Typed", "\n  ")).toBe(1);
    expect(leadingOfTheValueEditedIn("Typed", "")).toBe(0);
  });

  it("compares texts with each run of whitespace as one space and no edges", () => {
    expect(comparableText("\n  Two \t words\n")).toBe("Two words");
    expect(comparableText("Two words")).toBe(comparableText("  Two\n\nwords "));
  });
});

describe("whether a marked text shows the whole value", () => {
  const markedWhole = (value: string): string =>
    withMarker(value, toStegaPayload(title, markedValueOf(value)));

  it("says so when the text between the edges of the template is as long as the marker says", () => {
    expect(showsTheWholeValue(renderedIn("\n    ", markedWhole("Hello"), "\n  "))).toBe(true);
    expect(showsTheWholeValue(renderedIn("\n  ", markedWhole("  Indented "), "\n"))).toBe(true);
    expect(showsTheWholeValue(markedWhole("Two\nlines"))).toBe(true);
  });

  it("counts a carriage return before a line feed, or alone, as the one line feed the browser reads", () => {
    const value = "Two\r\nlines\rof text";
    const read = markedWhole(value).replaceAll(/\r\n?/gu, "\n");

    expect(markedValueOf(value)).toEqual({
      leadingWhitespace: 0,
      length: "Two\nlines\nof text".length,
    });
    expect(showsTheWholeValue(read)).toBe(true);
  });

  it("says not when the text shows part of the value, or more than it", () => {
    const marker = markedWhole("Every campaign on *one calendar*.").slice(
      "Every campaign on *one calendar*.".length
    );

    expect(showsTheWholeValue(marker)).toBe(false);
    expect(showsTheWholeValue(`.${marker}`)).toBe(false);
    expect(showsTheWholeValue(`© ${markedWhole("Example Inc.")}`)).toBe(false);
  });

  it("takes a marker that does not say the length as showing the whole value", () => {
    expect(
      showsTheWholeValue(`.${marked("Every campaign.").slice("Every campaign.".length)}`)
    ).toBe(true);
    expect(showsTheWholeValue(marked("Every campaign.").slice("Every campaign".length))).toBe(true);
  });
});
