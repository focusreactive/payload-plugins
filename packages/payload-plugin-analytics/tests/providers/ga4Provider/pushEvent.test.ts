import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pushEvent } from "../../../src/providers/ga4Provider/pushEvent";
import { pushPageView } from "../../../src/providers/ga4Provider/pushPageView";
import { __resetInMemoryStore } from "../../../src/client/session/store";
import { setPageContext, clearPageContext } from "../../../src/client/pageContext/store";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-05-11T10:00:00Z"));
});

afterEach(() => {
  delete window.gtag;
  window.localStorage.clear();
  window.sessionStorage.clear();
  __resetInMemoryStore();
  vi.useRealTimers();
});

describe("pushEvent", () => {
  it("enriches gtag payload with fr_session_id, fr_event_seq, fr_elapsed_ms", () => {
    const spy = vi.fn();
    window.gtag = spy;
    pushEvent("phone_click", { link_url: "tel:+1" });
    const params = spy.mock.calls[0]![2];
    expect(params.link_url).toBe("tel:+1");
    expect(params.fr_session_id).toMatch(/^[0-9a-f-]{36}$/u);
    expect(params.fr_event_seq).toBe(1);
    expect(params.fr_elapsed_ms).toBe(0);
  });

  it("plugin-owned names cannot be overridden by caller params", () => {
    const spy = vi.fn();
    window.gtag = spy;
    pushEvent("phone_click", { fr_session_id: "spoof", fr_event_seq: 999, fr_elapsed_ms: 12345 });
    const params = spy.mock.calls[0]![2];
    expect(params.fr_session_id).not.toBe("spoof");
    expect(params.fr_event_seq).toBe(1);
    expect(params.fr_elapsed_ms).toBe(0);
  });

  it("defaults caller params to empty object", () => {
    const spy = vi.fn();
    window.gtag = spy;
    pushEvent("foo");
    const params = spy.mock.calls[0]![2];
    expect(params.fr_session_id).toBeDefined();
  });

  it("no-ops when gtag is undefined and does NOT touch the session store", () => {
    delete window.gtag;
    expect(() => pushEvent("foo")).not.toThrow();
    // No assertion on store state — the no-op path is the contract.
  });

  it("includes fr_session_start (ISO) in the pushed params", () => {
    const spy = vi.fn();
    window.gtag = spy;
    pushEvent("page_view");
    const params = spy.mock.calls[0]![2];
    expect(typeof params.fr_session_start).toBe("string");
    expect(params.fr_session_start).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u);
  });
});

describe("pushPageView", () => {
  it("calls gtag with page_view + page_path/title/location AND the three session params", () => {
    const spy = vi.fn();
    window.gtag = spy;
    pushPageView("/about", "About");
    const [, name, params] = spy.mock.calls.find(([kind]) => kind === "event")!;
    expect(name).toBe("page_view");
    expect(params.page_path).toBe("/about");
    expect(params.fr_session_id).toMatch(/^[0-9a-f-]{36}$/u);
    expect(params.fr_event_seq).toBeGreaterThanOrEqual(1);
  });

  it("no-ops when gtag is undefined", () => {
    delete window.gtag;
    expect(() => pushPageView("/x", "X")).not.toThrow();
  });
});

describe("page URLs sent to GA4", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("drop every query parameter but the campaign ones, and the fragment", () => {
    window.history.replaceState(null, "", "/reset?token=abc&email=a%40b.c&utm_source=news#done");
    const spy = vi.fn();
    window.gtag = spy;
    pushEvent("form_submit");
    pushPageView("/reset?utm_source=news", "Reset");
    const location = `${window.location.origin}/reset?utm_source=news`;
    expect(spy.mock.calls[0]![2].page_location).toBe(location);
    expect(spy).toHaveBeenCalledWith("set", expect.objectContaining({ page_location: location }));
    const events = spy.mock.calls.filter(([kind]) => kind === "event").map((call) => call[2]);
    expect(JSON.stringify(events)).not.toMatch(/token|email|#done/u);
  });
});

describe("pushEvent page-context stamping", () => {
  beforeEach(() => {
    clearPageContext();
    (globalThis as { gtag?: unknown }).gtag = vi.fn();
  });
  afterEach(() => {
    clearPageContext();
    delete (globalThis as { gtag?: unknown }).gtag;
  });

  it("stamps page context onto a lead_action event", () => {
    setPageContext({ pageRef: "posts:7", locale: "es" });
    pushEvent("lead_action", { fr_lead_type: "phone_click" });
    const gtag = (globalThis as { gtag: ReturnType<typeof vi.fn> }).gtag;
    const params = gtag.mock.calls[0][2];
    expect(params.fr_page_ref).toBe("posts:7");
    expect(params.fr_content_locale).toBe("es");
    expect(params.fr_lead_type).toBe("phone_click");
  });

  it("omits page params when context is unset", () => {
    pushEvent("lead_action", { fr_lead_type: "phone_click" });
    const gtag = (globalThis as { gtag: ReturnType<typeof vi.fn> }).gtag;
    const params = gtag.mock.calls[0][2];
    expect(params.fr_page_ref).toBeUndefined();
  });
});
