import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { pushPageView } from "../../../src/providers/ga4Provider/pushPageView";
import { setPageContext, clearPageContext } from "../../../src/client/pageContext/store";

describe("pushPageView page-context stamping", () => {
  beforeEach(() => {
    clearPageContext();
    (globalThis as { gtag?: unknown }).gtag = vi.fn();
  });
  afterEach(() => {
    clearPageContext();
    delete (globalThis as { gtag?: unknown }).gtag;
    window.history.replaceState(null, "", "/");
  });

  it("stamps fr_page_ref and fr_content_locale when context is set", () => {
    setPageContext({ pageRef: "page:42", locale: "en" });
    pushPageView("/about", "About");
    const gtag = (globalThis as { gtag: ReturnType<typeof vi.fn> }).gtag;
    const params = gtag.mock.calls.find(([kind]) => kind === "event")![2];
    expect(params.fr_page_ref).toBe("page:42");
    expect(params.fr_content_locale).toBe("en");
    expect(params.page_path).toBe("/about");
  });

  it("omits page params when no context is set", () => {
    pushPageView("/about", "About");
    const gtag = (globalThis as { gtag: ReturnType<typeof vi.fn> }).gtag;
    const params = gtag.mock.calls.find(([kind]) => kind === "event")![2];
    expect(params.fr_page_ref).toBeUndefined();
    expect(params.fr_content_locale).toBeUndefined();
  });

  it("sends GA4 the page URL without query parameters that are not campaign tags", () => {
    window.history.replaceState(null, "", "/reset?token=abc&email=a%40b.c&utm_source=news#step");
    pushPageView("/reset", "Reset");
    const gtag = (globalThis as { gtag: ReturnType<typeof vi.fn> }).gtag;
    const expected = `${window.location.origin}/reset?utm_source=news`;
    expect(gtag).toHaveBeenCalledWith("set", expect.objectContaining({ page_location: expected }));
    const params = gtag.mock.calls.find(([kind]) => kind === "event")![2];
    expect(params.page_location).toBe(expected);
    expect(JSON.stringify(gtag.mock.calls)).not.toMatch(/token|a%40b|a@b/u);
  });
});
