import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { VisualEditingMode } from "../../src/client/visualEditingMode";

import { hearFocusedBlock } from "../../src/client/focusBlock";
import { ADMIN_ORIGIN, restorePreviewWindow, stubAdminWindow } from "../support/previewWindow";

const POST = { collectionSlug: "page", docId: "7", kind: "collection", type: "ve:focus-block" };

describe("the page follows the block the editor works on in the form", () => {
  let mode: VisualEditingMode;
  let stop: () => void;
  let scrollTo: ReturnType<typeof vi.fn>;
  let reduced: boolean;
  let rects: Map<Element, DOMRect>;
  const admin = { postMessage: vi.fn() };

  const block = (key: string, rect: DOMRect, docId = "7") => {
    const element = document.createElement("section");
    element.setAttribute("data-ve-key", key);
    element.setAttribute("data-ve-path", "blocks.0.title");
    element.setAttribute("data-ve-collection", "page");
    element.setAttribute("data-ve-doc-id", docId);
    document.body.append(element);
    rects.set(element, rect);
    return element;
  };

  const hear = (key: string) => {
    const event = new MessageEvent("message", {
      data: { ...POST, key },
      origin: ADMIN_ORIGIN,
    });
    Object.defineProperty(event, "source", { value: admin });
    window.dispatchEvent(event);
  };

  const pulses = () => document.querySelectorAll('[data-ve-layer="pulse"]');

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
    rects = new Map();
    mode = "always";
    reduced = false;
    scrollTo = vi.fn();
    stubAdminWindow(admin);
    Object.assign(window, { innerHeight: 600, scrollTo, scrollY: 1000 });
    window.matchMedia = vi.fn(() => ({ matches: reduced })) as never;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        return rects.get(this) ?? new DOMRect(0, 0, 0, 0);
      }
    );
    stop = hearFocusedBlock(
      window,
      () => ADMIN_ORIGIN,
      () => mode
    );
  });

  afterEach(() => {
    stop();
    restorePreviewWindow();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("scrolls smoothly to the union of the marked elements of the row, found by its id", () => {
    block("blocks.aaa.title", new DOMRect(0, 900, 800, 50));
    block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50));
    block("blocks.bbb.text", new DOMRect(0, 1300, 800, 200));

    hear("blocks.bbb");

    expect(scrollTo).toHaveBeenCalledWith({ behavior: "smooth", top: 1000 + 1200 - 0 - 16 });
  });

  it("does not take the block at the same index for the one with the id", () => {
    block("blocks.aaa.title", new DOMRect(0, 900, 800, 50));

    hear("blocks.zzz");

    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("goes to the nested row, and to its outer row when the page marks nothing of the nested one", () => {
    block("blocks.bbb.cards.c2.title", new DOMRect(0, 1400, 300, 40));
    block("blocks.bbb.heading", new DOMRect(0, 1100, 800, 40));

    hear("blocks.bbb.cards.c2");
    expect(scrollTo).toHaveBeenLastCalledWith({ behavior: "smooth", top: 1000 + 1400 - 16 });

    hear("blocks.bbb.items.x9");
    expect(scrollTo).toHaveBeenLastCalledWith({ behavior: "smooth", top: 1000 + 1100 - 16 });
  });

  it("ignores the block of another document", () => {
    block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50), "8");

    hear("blocks.bbb");

    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("leaves a block that is in view, and pulses it", () => {
    block("blocks.bbb.title", new DOMRect(20, 100, 760, 200));

    hear("blocks.bbb");

    expect(scrollTo).not.toHaveBeenCalled();
    expect(pulses()).toHaveLength(1);
  });

  it("pulses a block after it was scrolled to, where the marks show, and not in the mode off", async () => {
    block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50));
    hear("blocks.bbb");
    await vi.advanceTimersByTimeAsync(800);
    expect(pulses()).toHaveLength(1);
    pulses()[0]?.remove();

    mode = "off";
    hear("blocks.bbb");
    await vi.advanceTimersByTimeAsync(800);

    expect(scrollTo).toHaveBeenCalledTimes(2);
    expect(pulses()).toHaveLength(0);
  });

  it("scrolls at once and does not pulse when the editor asks for less motion", async () => {
    reduced = true;
    block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50));

    hear("blocks.bbb");
    await vi.advanceTimersByTimeAsync(800);

    expect(scrollTo).toHaveBeenCalledWith({ behavior: "auto", top: 1000 + 1200 - 16 });
    expect(pulses()).toHaveLength(0);
  });

  it("leaves room for a sticky header", () => {
    const header = document.createElement("header");
    header.setAttribute("data-ve-cover", "");
    document.body.append(header);
    rects.set(header, new DOMRect(0, 0, 800, 80));
    block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50));

    hear("blocks.bbb");

    expect(scrollTo).toHaveBeenCalledWith({ behavior: "smooth", top: 1000 + 1200 - 80 - 16 });
  });

  it("does not answer a press on the page, or the page being edited, so the form never pulls it back", () => {
    block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50));
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));

    hear("blocks.bbb");
    expect(scrollTo).not.toHaveBeenCalled();

    vi.advanceTimersByTime(2000);
    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    editor.tabIndex = 0;
    document.body.append(editor);
    editor.focus();
    hear("blocks.bbb");
    expect(scrollTo).not.toHaveBeenCalled();

    editor.remove();
    hear("blocks.bbb");
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it("hears nothing from a window that is not the admin", () => {
    block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50));
    const event = new MessageEvent("message", {
      data: { ...POST, key: "blocks.bbb" },
      origin: "https://evil.example",
    });
    Object.defineProperty(event, "source", { value: admin });

    window.dispatchEvent(event);

    expect(scrollTo).not.toHaveBeenCalled();
  });
});
