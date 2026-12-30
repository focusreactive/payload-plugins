import { describe, expect, it } from "vitest";

import { fieldDomIdOf, isRowPathPrefix, rowPathFromIds } from "../src/lib/domPath";

describe("Payload DOM ids", () => {
  it("finds a field by the id Payload gives it", () => {
    expect(fieldDomIdOf("layout.0.items")).toBe("field-layout__0__items");
  });

  it("keeps dashes in field names that the row id alone would make ambiguous", () => {
    expect(
      rowPathFromIds({ fieldWrapperId: "field-my-items", rowContainerId: "my-items-row-0" })
    ).toBe("my-items.0");
    expect(
      rowPathFromIds({ fieldWrapperId: "field-my__items", rowContainerId: "my-items-row-0" })
    ).toBe("my.items.0");
  });

  it("refuses ids that do not describe the same row", () => {
    expect(
      rowPathFromIds({ fieldWrapperId: "field-layout", rowContainerId: "layout-0-items-row-2" })
    ).toBeNull();
    expect(rowPathFromIds({ fieldWrapperId: "nope", rowContainerId: "layout-row-0" })).toBeNull();
  });

  it("tells row paths below a row", () => {
    expect(isRowPathPrefix("layout.0", "layout.0.items.1")).toBe(true);
    expect(isRowPathPrefix("layout.0", "layout.0")).toBe(true);
    expect(isRowPathPrefix("layout.1", "layout.10")).toBe(false);
  });
});
