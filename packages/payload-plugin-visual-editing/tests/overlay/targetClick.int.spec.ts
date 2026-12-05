import type { MockInstance } from "vitest";

import type { Overlay, OverlayCtx } from "../../src/client/createOverlay";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createOverlay } from "../../src/client/createOverlay";
import {
  DATA_VE_COLLECTION_ATTR,
  DATA_VE_DOC_ID_ATTR,
  DATA_VE_PATH_ATTR,
} from "../../src/shared/protocol";

import { click, overlayCtx } from "../support/overlay";
import { ADMIN_ORIGIN } from "../support/previewWindow";

const buildAdminEditUrl = vi.fn(({ path }: { path: string }) => `/admin/edit?path=${path}`);

const ctx = overlayCtx({ buildAdminEditUrl, mode: "hover" });

describe("click on a highlighted target", () => {
  let main: HTMLElement;
  let anchor: HTMLAnchorElement;
  let label: HTMLSpanElement;
  let anchorClick: ReturnType<typeof vi.fn>;
  let open: MockInstance<typeof window.open>;
  let dispose: () => void;

  beforeEach(() => {
    document.body.innerHTML = "";
    main = document.createElement("main");
    anchor = document.createElement("a");
    anchor.href = "#pricing";
    anchor.setAttribute(DATA_VE_PATH_ATTR, "hero.0.actions.0.label");
    anchor.setAttribute(DATA_VE_COLLECTION_ATTR, "page");
    anchor.setAttribute(DATA_VE_DOC_ID_ATTR, "1");
    label = document.createElement("span");
    label.textContent = "Start free";
    anchor.append(label);
    main.append(anchor);
    document.body.append(main);

    anchorClick = vi.fn();
    anchor.addEventListener("click", anchorClick);
    open = vi.spyOn(window, "open").mockImplementation(() => null);
    ({ dispose } = createOverlay(main, () => ctx));
  });

  afterEach(() => {
    dispose();
    open.mockRestore();
    document.getSelection()?.removeAllRanges();
  });

  it("opens the field instead of following the link", () => {
    const event = click(label);

    expect(open).toHaveBeenCalledWith(
      `${ADMIN_ORIGIN}/admin/edit?path=hero.0.actions.0.label`,
      "_blank"
    );
    expect(event.defaultPrevented).toBe(true);
    expect(anchorClick).not.toHaveBeenCalled();
  });

  it("lets a modifier click through to the page", () => {
    const event = click(label, { metaKey: true });

    expect(open).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(anchorClick).toHaveBeenCalledTimes(1);
  });

  it("lets a middle click follow the link", () => {
    const event = click(label, { button: 1 });

    expect(event.defaultPrevented).toBe(false);
  });

  it("lets a non-primary button click through to the page", () => {
    const event = click(label, { button: 1 });

    expect(open).not.toHaveBeenCalled();
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(false);
  });

  it("lets a click that ends a text selection reach the page, without following the link", () => {
    document.getSelection()?.selectAllChildren(label);

    const event = click(label);

    expect(open).not.toHaveBeenCalled();
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it("keeps the second click of a double-click from following the link", () => {
    click(label, { detail: 1 });
    document.getSelection()?.selectAllChildren(label);

    const secondClick = click(label, { detail: 2 });

    expect(secondClick.defaultPrevented).toBe(true);
    expect(open).toHaveBeenCalledTimes(1);
    expect(anchorClick).not.toHaveBeenCalled();
  });

  it("ignores clicks outside any target", () => {
    const outside = document.createElement("p");
    main.append(outside);

    click(outside);

    expect(open).not.toHaveBeenCalled();
  });

  it("stops intercepting after dispose", () => {
    dispose();

    click(label);

    expect(open).not.toHaveBeenCalled();
    expect(anchorClick).toHaveBeenCalledTimes(1);
  });
});

describe("links while visual editing is on", () => {
  let main: HTMLElement;
  let plain: HTMLAnchorElement;
  let button: HTMLButtonElement;
  let overlay: ReturnType<typeof createOverlay>;
  let mode: "hover" | "off";

  beforeEach(() => {
    document.body.innerHTML = "";
    main = document.createElement("main");
    plain = document.createElement("a");
    plain.href = "#about";
    plain.textContent = "About";
    button = document.createElement("button");
    button.textContent = "Menu";
    main.append(plain, button);
    document.body.append(main);
    mode = "hover";
    overlay = createOverlay(main, () => overlayCtx({ mode }));
  });

  afterEach(() => overlay.dispose());

  it("does not navigate on a click on a link no field marks", () => {
    expect(click(plain).defaultPrevented).toBe(true);
  });

  it("still lets the page's own handlers of that link run", () => {
    const heard = vi.fn();
    plain.addEventListener("click", heard);

    click(plain);

    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("does not navigate on a click the keyboard made on the link", () => {
    expect(click(plain, { detail: 0 }).defaultPrevented).toBe(true);
  });

  it("lets a modifier click on the link through", () => {
    expect(click(plain, { ctrlKey: true }).defaultPrevented).toBe(false);
  });

  it("leaves a button to the page", () => {
    expect(click(button).defaultPrevented).toBe(false);
  });

  it("lets the links work again once the mode is off", () => {
    mode = "off";
    overlay.applyMode();

    expect(click(plain).defaultPrevented).toBe(false);
  });
});

describe("a link in the Live Preview with the mode off", () => {
  let main: HTMLElement;
  let overlay: Overlay;
  let mode: "always" | "hover" | "off";

  const link = (href: string, attrs: Record<string, string> = {}) => {
    const anchor = document.createElement("a");
    anchor.href = href;
    for (const [name, value] of Object.entries(attrs)) anchor.setAttribute(name, value);
    anchor.textContent = "Link";
    main.append(anchor);
    return anchor;
  };

  const start = (overrides: Partial<OverlayCtx> = {}) => {
    overlay = createOverlay(main, () => overlayCtx({ instantPreview: true, mode, ...overrides }));
  };

  beforeEach(() => {
    document.body.innerHTML = "";
    main = document.createElement("main");
    document.body.append(main);
    mode = "off";
  });

  afterEach(() => overlay.dispose());

  it("does not navigate on a click, or on a click the keyboard made", () => {
    start();
    const anchor = link("/portfolio/headless-cms/");

    expect(click(anchor).defaultPrevented).toBe(true);
    expect(click(anchor, { detail: 0 }).defaultPrevented).toBe(true);
  });

  it("does not navigate on a click inside a shadow root of the page", () => {
    start();
    const host = document.createElement("div");
    main.append(host);
    const inner = document.createElement("a");
    inner.href = "/portfolio/";
    host.attachShadow({ mode: "open" }).append(inner);

    expect(click(inner, { composed: true }).defaultPrevented).toBe(true);
  });

  it("lets a modifier click, a middle click, a link to another tab and an in-page hash link go on", () => {
    start();
    const anchor = link("/portfolio/");

    expect(click(anchor, { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(click(anchor, { metaKey: true }).defaultPrevented).toBe(false);
    expect(click(anchor, { button: 1 }).defaultPrevented).toBe(false);
    expect(click(link("/portfolio/", { target: "_blank" })).defaultPrevented).toBe(false);
    expect(click(link("#section")).defaultPrevented).toBe(false);
  });

  it("lets a mailto, a tel and a download link go on", () => {
    start();

    expect(click(link("mailto:hello@example.com")).defaultPrevented).toBe(false);
    expect(click(link("tel:+15550100")).defaultPrevented).toBe(false);
    expect(click(link("/files/cv.pdf", { download: "" })).defaultPrevented).toBe(false);
    expect(click(link("/portfolio/")).defaultPrevented).toBe(true);
  });

  it("leaves a page that is not in the Live Preview alone", () => {
    start({ instantPreview: false });

    expect(click(link("/portfolio/")).defaultPrevented).toBe(false);
  });

  describe("to a page of the same origin", () => {
    const navigate = vi.fn();

    beforeEach(() => navigate.mockClear());

    it("goes to the preview the site names for it, in the same frame", () => {
      const previewUrlOf = vi.fn((url: URL) => `/preview/?slug=${url.pathname.slice(1, -1)}`);
      start({ navigate, previewUrlOf });

      const event = click(link("/portfolio/headless-cms/"));

      expect(event.defaultPrevented).toBe(true);
      expect(previewUrlOf).toHaveBeenCalledWith(
        new URL("/portfolio/headless-cms/", window.location.href)
      );
      expect(navigate).toHaveBeenCalledWith(
        new URL("/preview/?slug=portfolio/headless-cms", window.location.href).href
      );
    });

    it("is kept from navigating when the site names no preview, or none for the link", () => {
      start({ navigate, previewUrlOf: () => null });
      expect(click(link("/portfolio/")).defaultPrevented).toBe(true);
      overlay.dispose();

      start({ navigate });
      expect(click(link("/portfolio/")).defaultPrevented).toBe(true);
      expect(navigate).not.toHaveBeenCalled();
    });

    it("goes only to an http(s) page of its own origin, whatever the site names", () => {
      for (const named of [
        "https://elsewhere.example/page/",
        "blob:https://localhost/abc",
        "data:text/html,x",
        "http://[bad",
      ]) {
        navigate.mockClear();
        start({ navigate, previewUrlOf: () => named });
        expect(click(link("/portfolio/")).defaultPrevented).toBe(true);
        expect(navigate).not.toHaveBeenCalled();
        overlay.dispose();
      }
    });

    it("is not asked for a link to another origin, a modifier click, or a hash link", () => {
      const previewUrlOf = vi.fn(() => "/preview/");
      start({ navigate, previewUrlOf });

      expect(click(link("https://elsewhere.example/page/")).defaultPrevented).toBe(true);
      expect(click(link("/portfolio/"), { ctrlKey: true }).defaultPrevented).toBe(false);
      expect(click(link("#top")).defaultPrevented).toBe(false);
      expect(previewUrlOf).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
    });

    it("does not go to a preview in the modes that edit", () => {
      mode = "hover";
      start({ navigate, previewUrlOf: () => "/preview/" });

      expect(click(link("/portfolio/")).defaultPrevented).toBe(true);
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  it("holds links back as before in the modes that edit, and stops its own guard when one is chosen", () => {
    start();
    const anchor = link("/portfolio/");
    mode = "hover";
    overlay.applyMode();
    expect(click(anchor).defaultPrevented).toBe(true);

    mode = "off";
    overlay.applyMode();
    expect(click(anchor).defaultPrevented).toBe(true);
    overlay.dispose();
    expect(click(anchor).defaultPrevented).toBe(false);
  });
});
