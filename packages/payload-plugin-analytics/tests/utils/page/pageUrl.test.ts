import { afterEach, describe, expect, it } from "vitest";
import { campaignQuery, pageUrlParams } from "../../../src/utils/page/pageUrl";

afterEach(() => window.history.replaceState(null, "", "/"));

describe("campaignQuery", () => {
  it("keeps campaign parameters and drops the rest", () => {
    expect(campaignQuery("?q=secret&utm_source=news&gclid=1&session=abc")).toBe(
      "?utm_source=news&gclid=1"
    );
    expect(campaignQuery("q=only")).toBe("");
  });
});

describe("pageUrlParams", () => {
  it("strips the query and fragment from the page URL and the referrer", () => {
    window.history.replaceState(null, "", "/reset?token=abc&utm_campaign=x#step");
    expect(pageUrlParams()).toEqual({
      page_location: `${window.location.origin}/reset?utm_campaign=x`,
      page_referrer: "",
    });
  });
});
