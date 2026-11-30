import { describe, expect, it } from "vitest";

import type { VeIdentity } from "../../src/shared/shared";

import { toStegaPayload } from "../../src/shared/shared";
import {
  comparableText,
  edgesLeftIn,
  edgesOutsideTheEditOf,
  indentInsideTheEditOf,
  leadingOfTheValueEditedIn,
  leadingOfTheValueMarkedIn,
  NO_EDGES,
  shownTextOf,
  templateEdgesOf,
  valueIn,
  valueShownIn,
} from "../../src/shared/shownValue";
import { withMarker, withoutMarker } from "../../src/shared/stegaText";

const title: VeIdentity = {
  collectionSlug: "pages",
  docId: "1",
  kind: "collection",
  path: "title",
};

const marked = (value: string, leading = 0): string =>
  withMarker(value, toStegaPayload(title, leading));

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

    expect(leadingOfTheValueMarkedIn(original)).toBe(2);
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
    expect(leadingOfTheValueMarkedIn("Plain")).toBe(0);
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

    expect(edgesOutsideTheEditOf(edges, alone)).toBe(NO_EDGES);
    expect(indentInsideTheEditOf(edges, alone)).toBe("\n  ");
    expect(edgesOutsideTheEditOf(edges, shared)).toBe(edges);
    expect(indentInsideTheEditOf(edges, shared)).toBe("");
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
