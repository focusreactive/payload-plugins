import { describe, expect, it } from "vitest";

import { addAllReason } from "../addAllReason.js";

const open = { grouped: false, queuing: false, totalDocs: 40, limit: 500 };

describe("why Add all cannot be pressed", () => {
  it("has none for a list that fits one request", () => {
    expect(addAllReason(open)).toBeNull();
    expect(addAllReason({ ...open, totalDocs: 500 })).toBeNull();
  });

  it("asks to ungroup a grouped list, before anything else", () => {
    expect(addAllReason({ ...open, grouped: true, totalDocs: 9000 })).toBe(
      "Ungroup the list to add all"
    );
  });

  it("names the limit above it", () => {
    expect(addAllReason({ ...open, totalDocs: 2000 })).toBe(
      "2000 documents match; a translation takes at most 500 at a time — narrow the filter"
    );
  });

  it("waits while the list's count is unknown and has nothing to add for an empty list", () => {
    expect(addAllReason({ ...open, totalDocs: undefined })).toBe(
      "Counting the documents the list shows…"
    );
    expect(addAllReason({ ...open, totalDocs: 0 })).toBe("The list shows no documents");
  });

  it("says the translation is being queued, after the ungrouping and before the count", () => {
    expect(addAllReason({ ...open, queuing: true })).toBe("Translating the selected documents…");
    expect(addAllReason({ ...open, queuing: true, totalDocs: 2000 })).toBe(
      "Translating the selected documents…"
    );
    expect(addAllReason({ ...open, queuing: true, grouped: true })).toBe(
      "Ungroup the list to add all"
    );
  });
});
