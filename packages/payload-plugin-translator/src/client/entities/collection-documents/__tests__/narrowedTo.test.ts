import { describe, expect, it } from "vitest";

import { narrowedTo } from "../model/narrowedTo.js";

describe("a query narrowed to the documents known to be live", () => {
  it("keeps the list's own where and adds the ids beside it", () => {
    const where = { _status: { equals: "published" } };

    const narrowed = narrowedTo(
      { where, search: "f", sort: "-title", locale: "de" },
      new Set(["1", "3"])
    );

    expect(narrowed).toEqual({
      where: { and: [where, { id: { in: ["1", "3"] } }] },
      search: "f",
      sort: "-title",
      locale: "de",
    });
  });

  it("leaves out a where the list does not have, rather than sending an empty member", () => {
    const narrowed = narrowedTo({ locale: "en" }, new Set(["2"]));

    expect(narrowed).toEqual({ where: { and: [{ id: { in: ["2"] } }] }, locale: "en" });
  });

  it("names no ids when none is live, so the read matches nothing", () => {
    expect(narrowedTo({ locale: "en" }, new Set()).where).toEqual({ and: [{ id: { in: [] } }] });
  });
});
