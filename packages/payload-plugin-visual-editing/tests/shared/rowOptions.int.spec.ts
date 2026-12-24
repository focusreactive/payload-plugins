import { describe, expect, it } from "vitest";

import { readRowOptions } from "../../src/shared/rowOperation";

const OPTIONS = {
  addsRows: true,
  canUpdate: true,
  hidableRowIds: [],
  hiddenRowIds: [],
  isSortable: true,
  kind: "blocks",
  maxRows: null,
  minRows: 0,
  readOnly: false,
  rowIds: ["a"],
};

describe("the blocks of the options of a field, as the page reads them", () => {
  it("keep the group of a block that has one", () => {
    const options = readRowOptions({
      ...OPTIONS,
      blocks: [
        { group: "Media", label: "Video", slug: "video" },
        { label: "Hero", slug: "hero" },
      ],
    });

    expect(options?.blocks).toEqual([
      { group: "Media", label: "Video", slug: "video" },
      { label: "Hero", slug: "hero" },
    ]);
  });

  it("drop a group that is no text", () => {
    const options = readRowOptions({
      ...OPTIONS,
      blocks: [{ group: { en: "Media" }, label: "Video", slug: "video" }],
    });

    expect(options?.blocks).toEqual([{ label: "Video", slug: "video" }]);
  });
});
