import { describe, expect, it } from "vitest";

import { barNotes } from "../barNotes.js";

describe("the notes behind the bar's Help", () => {
  it("says only what is behind the original is translated where the plugin can tell", () => {
    expect(barNotes(true, 0)).toBe("Only what is behind the original is translated.");
  });

  it("says every field is translated where it cannot", () => {
    expect(barNotes(false, 0)).toBe("Every field of each document is translated.");
  });

  it("adds that a document already translating is skipped, only when one is", () => {
    expect(barNotes(true, 2)).toBe(
      "Only what is behind the original is translated. A document already queued or translating is skipped."
    );
  });
});
