import { describe, expect, it } from "vitest";

import { checkSiteOrigins } from "../../src/lib/siteFetch";

describe("siteOrigins", () => {
  it("accepts bare http and https origins", () => {
    expect(checkSiteOrigins(["https://my-site.com", "http://localhost:8080"])).toHaveLength(2);
  });

  it.each([
    [undefined],
    [[]],
    [["https://my-site.com/"]],
    [["https://my-site.com/preview"]],
    [["file:///etc"]],
    [["my-site.com"]],
  ])("refuses %j", (origins) => {
    expect(() => checkSiteOrigins(origins)).toThrow(/siteOrigins/u);
  });
});
