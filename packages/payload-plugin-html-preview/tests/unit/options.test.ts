import { describe, expect, it } from "vitest";

import { readAssetToken, signAssetToken } from "../../src/lib/assetToken";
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

describe("asset tokens", () => {
  it("name the origin they were signed for until they expire", () => {
    const token = signAssetToken("secret", "https://my-site.com", 0);
    expect(readAssetToken("secret", token, 1000)).toBe("https://my-site.com");
    expect(readAssetToken("secret", token, 60 * 60 * 1000 + 1)).toBeNull();
    expect(readAssetToken("other", token, 1000)).toBeNull();
    expect(readAssetToken("secret", token.replace(/^[^.]+/u, "zzzzzzzz"), 1000)).toBeNull();
  });
});
