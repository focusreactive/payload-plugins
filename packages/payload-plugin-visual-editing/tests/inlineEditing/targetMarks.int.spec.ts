import type { MockInstance } from "vitest";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Overlay, OverlayCtx } from "../../src/client/createOverlay";

import { createOverlay } from "../../src/client/createOverlay";
import {
  ACCENT_ADMIN_VAR,
  ACCENT_GLOBAL_VAR,
  ACCENT_VAR,
  CURSOR_STYLE_ID,
  DATA_VE_FRAME_ATTR,
  DATA_VE_MARK_ATTR,
  DATA_VE_MODE_ATTR,
  LABEL_CLASS,
} from "../../src/client/overlay/constants";
import { applyVisualEditingField } from "../../src/client/visualEditingField";
import { defaultBuildAdminEditUrl } from "../../src/shared/buildAdminEditUrl";

import { markedText } from "../support/markedData";
import { click, overlayCtx } from "../support/overlay";
import { VE_OPEN_FORMS_TYPE } from "../../src/shared/protocol";
import {
  ADMIN_ORIGIN,
  postFromAdmin,
  restorePreviewWindow,
  stubAdminWindow,
} from "../support/previewWindow";

const PAGE = { collectionSlug: "page", docId: "1", kind: "collection" } as const;

const SETTINGS = { collectionSlug: "settings", kind: "global" } as const;

const colorOf = (element: HTMLElement) => element.style.background;

const draws = (css: string, variable: string) => css.includes(`var(${variable},`);

describe("the colour of a target follows where its click goes", () => {
  let main: HTMLElement;
  let heading: HTMLElement;
  let tagline: HTMLElement;
  let navLabel: HTMLElement;
  let overlay: Overlay;
  let open: MockInstance<typeof window.open>;

  const label = () => document.querySelector<HTMLElement>(`.${LABEL_CLASS}`) as HTMLElement;

  const frameBorders = () =>
    Array.from(document.querySelectorAll<HTMLElement>(`[${DATA_VE_FRAME_ATTR}]`)).map(
      (frame) => frame.style.border
    );

  const start = (overrides: Partial<OverlayCtx> = {}) => {
    overlay = createOverlay(main, () =>
      overlayCtx({
        buildAdminEditUrl: defaultBuildAdminEditUrl,
        inlineEditing: true,
        mode: "hover",
        ...overrides,
      })
    );
  };

  const hover = (element: HTMLElement) => element.dispatchEvent(new MouseEvent("mouseenter"));

  beforeEach(() => {
    document.body.innerHTML = "";
    main = document.createElement("main");
    heading = document.createElement("h1");
    heading.textContent = markedText("Hello", { ...PAGE, path: "title" });
    tagline = document.createElement("p");
    tagline.textContent = markedText("Tagline", { ...SETTINGS, path: "tagline" });
    navLabel = document.createElement("a");
    navLabel.textContent = "Blog";
    applyVisualEditingField(navLabel, { collection: "header", id: 3 }, "nav.1.label");
    main.append(heading, tagline, navLabel);
    document.body.append(main);
    open = vi.spyOn(window, "open").mockImplementation(() => null);
  });

  afterEach(() => {
    overlay.dispose();
    open.mockRestore();
  });

  it("keeps the accent on a target edited on the page", () => {
    start();

    hover(heading);

    expect(draws(colorOf(label()), ACCENT_VAR)).toBe(true);
  });

  it("draws a target that opens in the admin in the admin colour and opens it there", () => {
    start();

    hover(navLabel);
    click(navLabel);

    expect(draws(colorOf(label()), ACCENT_ADMIN_VAR)).toBe(true);
    expect(open).toHaveBeenCalledWith(
      `${ADMIN_ORIGIN}/admin/collections/header/3?veFocus=nav.1.label`,
      "_blank"
    );
  });

  it("draws a target of a global in the global colour and opens the global in the admin", () => {
    start();

    hover(tagline);
    click(tagline);

    expect(draws(colorOf(label()), ACCENT_GLOBAL_VAR)).toBe(true);
    expect(tagline.hasAttribute("contenteditable")).toBe(false);
    expect(open).toHaveBeenCalledWith(
      `${ADMIN_ORIGIN}/admin/globals/settings?veFocus=tagline`,
      "_blank"
    );
  });

  it("gives the frames the same colours in the Always mode", () => {
    start({ mode: "always" });

    const colors = frameBorders();

    expect(colors).toHaveLength(3);
    expect(colors.filter((border) => draws(border, ACCENT_GLOBAL_VAR))).toHaveLength(1);
    expect(colors.filter((border) => draws(border, ACCENT_ADMIN_VAR))).toHaveLength(1);
    expect(colors.filter((border) => draws(border, ACCENT_VAR))).toHaveLength(1);
  });

  it("edits a global on the page, in the accent, when the site keeps other documents inline", () => {
    start({ otherDocuments: "inline" });

    hover(tagline);
    click(tagline);

    expect(draws(colorOf(label()), ACCENT_VAR)).toBe(true);
    expect(tagline.getAttribute("contenteditable")).toBe("true");
    expect(open).not.toHaveBeenCalled();
  });

  it("marks nothing without editing on the page, where every click opens the admin", () => {
    start({ inlineEditing: false });

    hover(tagline);

    expect(draws(colorOf(label()), ACCENT_VAR)).toBe(true);
    hover(navLabel);
    expect(draws(colorOf(label()), ACCENT_VAR)).toBe(true);
  });

  it("leaves a collection document without an id in the accent, since it opens nowhere", () => {
    const orphan = document.createElement("p");
    orphan.textContent = markedText("Orphan", {
      collectionSlug: "page",
      kind: "collection",
      path: "orphan",
    });
    main.append(orphan);
    start();

    hover(orphan);

    expect(draws(colorOf(label()), ACCENT_VAR)).toBe(true);
  });

  it("draws a collection document that is not the page's own in the shared colour, the page's own in the accent", () => {
    const own = document.createElement("h2");
    own.textContent = markedText("Own", { ...PAGE, path: "subtitle" });
    main.append(own);
    start({ document: { collection: "page", id: 1 } });

    hover(navLabel);
    const shared = draws(colorOf(label()), ACCENT_GLOBAL_VAR);
    hover(own);

    expect(shared).toBe(true);
    expect(draws(colorOf(label()), ACCENT_VAR)).toBe(true);
    click(navLabel);
    expect(open).toHaveBeenCalledWith(
      `${ADMIN_ORIGIN}/admin/collections/header/3?veFocus=nav.1.label`,
      "_blank"
    );
  });

  it("draws a field of the page's own document that opens in the admin in the admin colour", () => {
    const own = document.createElement("h2");
    own.textContent = markedText("Own", { ...PAGE, path: "subtitle" });
    applyVisualEditingField(own, { collection: "page", id: 1 }, "subtitle");
    main.append(own);
    start({ document: { collection: "page", id: 1 } });

    hover(own);

    expect(draws(colorOf(label()), ACCENT_ADMIN_VAR)).toBe(true);
  });

  it("does not turn a collection page teal when it knows no page document of its own", () => {
    start();

    hover(heading);

    expect(draws(colorOf(label()), ACCENT_VAR)).toBe(true);
  });

  describe("the cursor and the mode the page can see", () => {
    const style = () => document.querySelector(`#${CURSOR_STYLE_ID}`);
    const markOf = (element: HTMLElement) => element.getAttribute(DATA_VE_MARK_ATTR);

    it("stamps the mark of each target, which the cursor rules read", () => {
      start();

      expect([heading, navLabel, tagline].map(markOf)).toEqual(["inline", "admin", "global"]);
      expect(style()?.textContent).toContain("cursor:text !important");
      expect(style()?.textContent).toContain("cursor:pointer !important");
    });

    it("follows the mode on the page root and keeps the style only while the mode is on", () => {
      start({ mode: "off" });
      expect(style()).toBeNull();
      expect(document.documentElement.hasAttribute(DATA_VE_MODE_ATTR)).toBe(false);

      const ctx = overlayCtx({
        buildAdminEditUrl: defaultBuildAdminEditUrl,
        inlineEditing: true,
        mode: "hover",
      });
      overlay.dispose();
      overlay = createOverlay(main, () => ctx);
      expect(document.documentElement.getAttribute(DATA_VE_MODE_ATTR)).toBe("hover");
      expect(style()).not.toBeNull();

      ctx.mode = "always";
      overlay.applyMode();
      expect(document.documentElement.getAttribute(DATA_VE_MODE_ATTR)).toBe("always");

      ctx.mode = "off";
      overlay.applyMode();
      expect(document.documentElement.hasAttribute(DATA_VE_MODE_ATTR)).toBe(false);
      expect(style()).toBeNull();
      expect(heading.hasAttribute(DATA_VE_MARK_ATTR)).toBe(false);
    });
  });

  describe("in a Live Preview frame while another admin tab shows another document", () => {
    const VARIANT = { collectionSlug: "page", docId: "25", kind: "collection" } as const;

    afterEach(() => restorePreviewWindow());

    it("keeps the document of the hosting admin as the page's own (amber, never teal; no live form values are held in this test)", async () => {
      const hostingAdmin = { postMessage: vi.fn() };
      const otherTab = { postMessage: vi.fn() };
      stubAdminWindow(hostingAdmin);
      const variantField = document.createElement("h2");
      variantField.textContent = markedText("Variant", { ...VARIANT, path: "title" });
      main.append(variantField);
      start();

      postFromAdmin(
        { open: [PAGE], takesEdits: { ...PAGE, locale: "en" }, type: VE_OPEN_FORMS_TYPE },
        { source: hostingAdmin }
      );
      postFromAdmin(
        { open: [VARIANT], takesEdits: { ...VARIANT, locale: "en" }, type: VE_OPEN_FORMS_TYPE },
        { source: otherTab }
      );

      expect(heading.getAttribute(DATA_VE_MARK_ATTR)).toBe("admin");
      expect(variantField.getAttribute(DATA_VE_MARK_ATTR)).toBe("global");
      hover(heading);
      expect(draws(colorOf(label()), ACCENT_ADMIN_VAR)).toBe(true);
    });
  });

  describe("opening another document from a Live Preview frame", () => {
    const postToAdmin = vi.fn();

    beforeEach(() => {
      postToAdmin.mockClear();
      stubAdminWindow({ postMessage: postToAdmin });
    });

    afterEach(() => restorePreviewWindow());

    const URL_OF_THE_GLOBAL = `${ADMIN_ORIGIN}/admin/globals/settings?veFocus=tagline`;

    it("opens the tab from the page, inside the click, and asks the admin for nothing", () => {
      open.mockReturnValue({} as Window);
      start();

      const event = click(tagline);

      expect(open).toHaveBeenCalledWith(URL_OF_THE_GLOBAL, "_blank");
      expect(event.defaultPrevented).toBe(true);
      expect(postToAdmin).not.toHaveBeenCalled();
    });

    it("does the same for the Edit badge, and leaves its link alone when the browser blocks the popup", () => {
      start();
      hover(tagline);

      const blocked = click(label());

      expect(open).toHaveBeenCalledWith(URL_OF_THE_GLOBAL, "_blank");
      expect(blocked.defaultPrevented).toBe(false);
      expect(label().getAttribute("href")).toBe(URL_OF_THE_GLOBAL);
      expect(label().getAttribute("target")).toBe("_blank");
      expect(postToAdmin).not.toHaveBeenCalled();
    });

    it("still asks the admin to focus a field of the document the page is about", () => {
      start({ document: { collection: "page", id: 1 } });
      hover(heading);

      click(label());

      expect(open).not.toHaveBeenCalled();
      expect(postToAdmin).toHaveBeenCalledTimes(1);
    });
  });

  describe("on a Live Preview page whose documents endpoint answers nothing", () => {
    const AWARD = { collectionSlug: "awards", docId: "9", kind: "collection" } as const;
    const postToAdmin = vi.fn();
    let award: HTMLElement;

    beforeEach(() => {
      postToAdmin.mockClear();
      stubAdminWindow({ postMessage: postToAdmin });
      vi.stubGlobal(
        "fetch",
        vi.fn(() => Promise.reject(new Error("blocked")))
      );
      award = document.createElement("h3");
      award.textContent = markedText("Award", { ...AWARD, path: "title" });
      main.append(award);
    });

    afterEach(() => {
      restorePreviewWindow();
      vi.unstubAllGlobals();
    });

    const fieldEdits = () =>
      postToAdmin.mock.calls.filter(
        ([message]) => (message as { path?: string }).path === "/visual-editing/field-edit"
      );

    it("draws another document teal and opens it in the admin, whatever the endpoint says", () => {
      start();
      postFromAdmin(
        { open: [PAGE], takesEdits: { ...PAGE, locale: "en" }, type: VE_OPEN_FORMS_TYPE },
        { source: window.parent }
      );

      hover(award);
      click(award);

      expect(award.getAttribute(DATA_VE_MARK_ATTR)).toBe("global");
      expect(award.hasAttribute("contenteditable")).toBe(false);
      expect(open).toHaveBeenCalledTimes(1);
      expect(fieldEdits()).toEqual([]);
    });

    it("decides nothing before the admin said which document the page is about", () => {
      start();

      hover(award);
      click(award);

      expect(award.getAttribute(DATA_VE_MARK_ATTR)).toBe("inline");
      expect(award.hasAttribute("contenteditable")).toBe(false);
      expect(fieldEdits()).toEqual([]);
    });
  });
});
