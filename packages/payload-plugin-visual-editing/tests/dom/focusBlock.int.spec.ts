import type { Mock } from "vitest";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { VisualEditingMode } from "../../src/client/visualEditingMode";

import { hearFocusedBlock } from "../../src/client/focusBlock";
import { ADMIN_ORIGIN, restorePreviewWindow, stubAdminWindow } from "../support/previewWindow";

const POST = { collectionSlug: "page", docId: "7", kind: "collection", type: "ve:focus-block" };

const frames = () =>
  [...document.querySelectorAll('[data-ve-layer="pulse"]')].flatMap((layer) => [...layer.children]);

describe("the page follows the block the editor works on in the form", () => {
  let mode: VisualEditingMode;
  let stop: () => void;
  let scrollTo: Mock;
  let reduced: boolean;
  let rects: Map<Element, DOMRect>;
  let pinnedToWindow: Set<Element>;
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

  const hear = (key: string, scope?: "field") => {
    const event = new MessageEvent("message", {
      data: { ...POST, key, ...(scope && { scope }) },
      origin: ADMIN_ORIGIN,
    });
    Object.defineProperty(event, "source", { value: admin });
    window.dispatchEvent(event);
  };

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        "Date",
        "requestAnimationFrame",
        "cancelAnimationFrame",
      ],
    });
    document.body.innerHTML = "";
    rects = new Map();
    mode = "always";
    reduced = false;
    pinnedToWindow = new Set();
    scrollTo = vi.fn(({ top }: { top: number }) => {
      const delta = top - window.scrollY;
      for (const [element, rect] of rects) {
        if (!pinnedToWindow.has(element)) {
          rects.set(element, new DOMRect(rect.x, rect.y - delta, rect.width, rect.height));
        }
      }
      Object.assign(window, { scrollY: top });
    });
    stubAdminWindow(admin);
    Object.assign(window, { innerHeight: 600, scrollTo, scrollY: 1000 });
    window.matchMedia = vi.fn(() => ({ matches: reduced })) as never;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element
    ) {
      return rects.get(this) ?? new DOMRect(0, 0, 0, 0);
    });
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

  it("scrolls to the field by the id of its row, and frames that element alone", async () => {
    block("blocks.aaa.title", new DOMRect(0, 900, 800, 50));
    block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50));
    block("blocks.bbb.text", new DOMRect(0, 1300, 800, 200));

    hear("blocks.bbb.title", "field");
    await vi.advanceTimersByTimeAsync(800);

    expect(scrollTo).toHaveBeenCalledWith({ behavior: "smooth", top: 1000 + 1200 - 16 });
    expect(frames()).toHaveLength(1);
  });

  it("does not take the field of the row at the same index for the one with the id", () => {
    block("blocks.aaa.title", new DOMRect(0, 900, 800, 50));

    hear("blocks.zzz.title", "field");

    expect(scrollTo).not.toHaveBeenCalled();
    expect(frames()).toHaveLength(0);
  });

  it("goes to the field of a nested row, and of a group", async () => {
    block("blocks.bbb.cards.c2.description", new DOMRect(0, 1400, 300, 40));
    block("blocks.bbb.cards.c1.description", new DOMRect(0, 1500, 300, 40));
    block("hero.heading.eyebrow", new DOMRect(0, 2000, 300, 40));

    hear("blocks.bbb.cards.c2.description", "field");
    expect(scrollTo).toHaveBeenLastCalledWith({ behavior: "smooth", top: 1000 + 1400 - 16 });

    hear("hero.heading.eyebrow", "field");
    expect(scrollTo).toHaveBeenLastCalledWith({ behavior: "smooth", top: 1000 + 2000 - 16 });
  });

  it("takes the first shown of the elements that carry the field", async () => {
    block("title", new DOMRect(0, 0, 0, 0));
    const shown = block("title", new DOMRect(0, 1200, 800, 50));
    block("title", new DOMRect(0, 1800, 800, 50));

    hear("title", "field");
    await vi.advanceTimersByTimeAsync(800);

    expect(scrollTo).toHaveBeenCalledWith({ behavior: "smooth", top: 1000 + 1200 - 16 });
    expect(frames()).toHaveLength(1);
    expect(shown.isConnected).toBe(true);
  });

  it("falls back from a field the page does not mark to the row, framing each of its elements", async () => {
    block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50));
    block("blocks.bbb.text", new DOMRect(0, 1300, 800, 200));

    hear("blocks.bbb.eyebrow", "field");
    await vi.advanceTimersByTimeAsync(800);

    expect(scrollTo).toHaveBeenCalledWith({ behavior: "smooth", top: 1000 + 1200 - 16 });
    expect(frames()).toHaveLength(2);
  });

  it("frames each element of a row for the header of the row", async () => {
    block("blocks.bbb.title", new DOMRect(20, 100, 760, 50));
    block("blocks.bbb.text", new DOMRect(20, 200, 760, 100));
    block("blocks.aaa.title", new DOMRect(20, 400, 760, 50));

    hear("blocks.bbb");

    expect(scrollTo).not.toHaveBeenCalled();
    expect(frames()).toHaveLength(2);
  });

  it("falls to the row when the element of the field is hidden, in a closed accordion", async () => {
    block("blocks.bbb.title", new DOMRect(0, 0, 0, 0));
    block("blocks.bbb.text", new DOMRect(0, 1300, 800, 200));

    hear("blocks.bbb.title", "field");
    await vi.advanceTimersByTimeAsync(800);

    expect(scrollTo).toHaveBeenCalledWith({ behavior: "smooth", top: 1000 + 1300 - 16 });
    expect(frames()).toHaveLength(1);
  });

  it("does nothing when nothing of it is shown", () => {
    block("blocks.bbb.title", new DOMRect(0, 0, 0, 0));

    hear("blocks.bbb.title", "field");

    expect(scrollTo).not.toHaveBeenCalled();
    expect(frames()).toHaveLength(0);
  });

  it("ignores the block of another document", () => {
    block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50), "8");

    hear("blocks.bbb.title", "field");

    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("frames a field that is in view already without scrolling, every time", () => {
    block("blocks.bbb.title", new DOMRect(20, 100, 760, 200));

    hear("blocks.bbb.title", "field");
    expect(frames()).toHaveLength(1);

    hear("blocks.bbb.title", "field");
    hear("blocks.bbb.title", "field");

    expect(scrollTo).not.toHaveBeenCalled();
    expect(frames()).toHaveLength(1);
  });

  it("frames in the colour of the mark of the element, and not in the mode off, which still scrolls", async () => {
    const element = block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50));
    element.setAttribute("data-ve-mark", "global");
    hear("blocks.bbb.title", "field");
    await vi.advanceTimersByTimeAsync(800);
    expect((frames()[0] as HTMLElement).style.border).toContain("var(--ve-accent-global");
    for (const layer of document.querySelectorAll('[data-ve-layer="pulse"]')) layer.remove();

    mode = "off";
    rects.set(element, new DOMRect(0, 1200, 800, 50));
    Object.assign(window, { scrollY: 1000 });
    hear("blocks.bbb.title", "field");
    await vi.advanceTimersByTimeAsync(800);

    expect(scrollTo).toHaveBeenCalledTimes(2);
    expect(frames()).toHaveLength(0);
  });

  it("scrolls at once and shows the frame without a fade when the editor asks for less motion", async () => {
    reduced = true;
    block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50));

    hear("blocks.bbb.title", "field");

    expect(scrollTo).toHaveBeenCalledWith({ behavior: "auto", top: 1000 + 1200 - 16 });
    expect(frames()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1300);
    expect(frames()).toHaveLength(0);
  });

  it("leaves room for a sticky header", () => {
    const header = document.createElement("header");
    header.setAttribute("data-ve-cover", "");
    document.body.append(header);
    rects.set(header, new DOMRect(0, 0, 800, 80));
    pinnedToWindow.add(header);
    block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50));

    hear("blocks.bbb.title", "field");

    expect(scrollTo).toHaveBeenCalledWith({ behavior: "smooth", top: 1000 + 1200 - 80 - 16 });
  });

  it("answers a message right after a press on the page, and leaves a page being edited alone", () => {
    block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50));
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));

    hear("blocks.bbb.title", "field");
    expect(scrollTo).toHaveBeenCalledTimes(1);

    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    editor.tabIndex = 0;
    document.body.append(editor);
    editor.focus();
    hear("blocks.bbb.title", "field");
    expect(scrollTo).toHaveBeenCalledTimes(1);

    editor.remove();
    for (const element of rects.keys()) rects.set(element, new DOMRect(0, 1200, 800, 50));
    Object.assign(window, { scrollY: 1000 });
    hear("blocks.bbb.title", "field");
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });

  const pinHeader = (
    rect: DOMRect,
    style: Partial<CSSStyleDeclaration> = { position: "fixed" }
  ) => {
    const header = document.createElement("header");
    Object.assign(header.style, style);
    document.body.append(header);
    rects.set(header, rect);
    pinnedToWindow.add(header);
    Object.assign(document, {
      elementsFromPoint: (x: number, y: number) =>
        [...rects]
          .filter(([, r]) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)
          .map(([el]) => el),
    });
    return header;
  };

  afterEach(() => Reflect.deleteProperty(document, "elementsFromPoint"));

  it("finds a fixed header the site did not mark, and scrolls the target below it", async () => {
    pinHeader(new DOMRect(0, 0, 800, 90));
    block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50));

    hear("blocks.bbb.title", "field");
    await vi.advanceTimersByTimeAsync(800);

    expect(scrollTo).toHaveBeenCalledWith({ behavior: "smooth", top: 1000 + 1200 - 90 - 16 });
    expect(frames()).toHaveLength(1);
  });

  it("finds a sticky bar at the bottom, and keeps the target above it", async () => {
    pinHeader(new DOMRect(0, 540, 800, 60), { position: "sticky" });
    block("blocks.bbb.title", new DOMRect(0, 530, 800, 50));

    hear("blocks.bbb.title", "field");
    await vi.advanceTimersByTimeAsync(800);

    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it("takes for a bar neither a narrow element, a tall one, a hidden one, nor a layer of the plugin", async () => {
    const narrow = pinHeader(new DOMRect(0, 0, 200, 90));
    const tall = pinHeader(new DOMRect(0, 0, 800, 400));
    const hidden = pinHeader(new DOMRect(0, 0, 800, 90), { opacity: "0", position: "fixed" });
    const layer = pinHeader(new DOMRect(0, 0, 800, 90));
    layer.setAttribute("data-ve-layer", "toolbar");
    expect([narrow, tall, hidden, layer]).toHaveLength(4);
    block("blocks.bbb.title", new DOMRect(0, 1200, 800, 50));

    hear("blocks.bbb.title", "field");

    expect(scrollTo).toHaveBeenCalledWith({ behavior: "smooth", top: 1000 + 1200 - 16 });
  });

  it("scrolls a target that sits under a bar out from under it, then frames it", async () => {
    pinHeader(new DOMRect(0, 0, 800, 90));
    block("blocks.bbb.title", new DOMRect(0, 20, 800, 40));
    block("blocks.bbb.text", new DOMRect(0, 300, 800, 100));

    hear("blocks.bbb.title", "field");
    await vi.advanceTimersByTimeAsync(800);

    expect(frames()).toHaveLength(1);
  });

  it("frames nothing when everything of it is hidden, clipped away or transparent, though it still scrolls", async () => {
    const hiddenOnes = [
      block("blocks.bbb.a", new DOMRect(0, 1200, 800, 50)),
      block("blocks.bbb.b", new DOMRect(0, 1300, 800, 50)),
      block("blocks.bbb.c", new DOMRect(0, 1400, 800, 50)),
    ];
    hiddenOnes[0]?.style.setProperty("visibility", "hidden");
    hiddenOnes[1]?.style.setProperty("opacity", "0");
    hiddenOnes[2]?.style.setProperty("display", "none");

    hear("blocks.bbb", undefined);
    await vi.advanceTimersByTimeAsync(800);

    expect(scrollTo).not.toHaveBeenCalled();
    expect(frames()).toHaveLength(0);
  });

  it("falls to the visible element of the row for a field that is clipped by an ancestor", async () => {
    const clip = document.createElement("div");
    clip.style.overflow = "hidden";
    document.body.append(clip);
    rects.set(clip, new DOMRect(0, 1200, 800, 10));
    const clipped = block("blocks.bbb.title", new DOMRect(0, 1300, 800, 50));
    clip.append(clipped);
    block("blocks.bbb.text", new DOMRect(0, 1400, 800, 100));

    hear("blocks.bbb.title", "field");
    await vi.advanceTimersByTimeAsync(800);

    expect(scrollTo).toHaveBeenCalledWith({ behavior: "smooth", top: 1000 + 1400 - 16 });
    expect(frames()).toHaveLength(1);
  });

  it("frames nothing for a field an unrelated element covers", async () => {
    block("blocks.bbb.title", new DOMRect(20, 100, 760, 50));
    const cover = document.createElement("div");
    document.body.append(cover);
    rects.set(cover, new DOMRect(0, 0, 800, 600));
    Object.assign(document, { elementsFromPoint: () => [cover] });

    hear("blocks.bbb.title", "field");

    expect(frames()).toHaveLength(0);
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

  it("draws no frame on the previous target when a second focus comes before the first scroll ends", async () => {
    block("blocks.far.title", new DOMRect(0, 1900, 800, 50));
    const near = block("blocks.near.title", new DOMRect(0, 100, 800, 50));
    pinnedToWindow.add(near);

    hear("blocks.far.title");
    hear("blocks.near.title");
    await vi.advanceTimersByTimeAsync(800);

    expect(frames()).toHaveLength(1);
    expect(document.querySelectorAll('[data-ve-layer="pulse"]')).toHaveLength(1);
    expect(near.isConnected).toBe(true);
  });

  it("draws nothing after teardown, when the scroll end comes late", async () => {
    block("blocks.far.title", new DOMRect(0, 1900, 800, 50));

    hear("blocks.far.title");
    stop();
    await vi.advanceTimersByTimeAsync(800);
    window.dispatchEvent(new Event("scrollend"));

    expect(frames()).toHaveLength(0);
  });

  describe("after a long smooth scroll", () => {
    const SCROLL_MS = 2000;
    const FRAME_MS = 16;

    const scrollSmoothlyOver = (durationMs: number) => {
      scrollTo.mockImplementation(({ top }: { top: number }) => {
        const from = window.scrollY;
        const originals = new Map(rects);
        const frameCount = Math.ceil(durationMs / FRAME_MS);
        let frame = 0;
        const timer = window.setInterval(() => {
          frame += 1;
          const reached = from + ((top - from) * Math.min(frame, frameCount)) / frameCount;
          for (const [element, rect] of originals) {
            if (!pinnedToWindow.has(element)) {
              rects.set(
                element,
                new DOMRect(rect.x, rect.y - (reached - from), rect.width, rect.height)
              );
            }
          }
          Object.assign(window, { scrollY: reached });
          window.dispatchEvent(new Event("scroll"));
          if (frame >= frameCount) window.clearInterval(timer);
        }, FRAME_MS);
      });
    };

    const frameTop = () => {
      const [frame] = frames();
      return frame instanceof HTMLElement ? frame.style.transform : "";
    };

    it("frames the field where it lands when the scroll outlasts the old fallback timer", async () => {
      scrollSmoothlyOver(SCROLL_MS);
      const title = block("blocks.bbb.title", new DOMRect(0, 3200, 800, 50));

      hear("blocks.bbb.title", "field");
      await vi.advanceTimersByTimeAsync(900);
      expect(frames()).toHaveLength(0);

      await vi.advanceTimersByTimeAsync(SCROLL_MS);

      const landed = title.getBoundingClientRect();
      expect(landed.top).toBe(16);
      expect(frames()).toHaveLength(1);
      expect(frameTop()).toBe(`translate(${0 - 2}px, ${landed.top - 2}px)`);
    });

    it("frames a field that is off-screen until the scroll ends", async () => {
      scrollSmoothlyOver(SCROLL_MS);
      block("blocks.far.title", new DOMRect(0, 8000, 800, 50));

      hear("blocks.far.title", "field");
      await vi.advanceTimersByTimeAsync(SCROLL_MS + 500);

      expect(frames()).toHaveLength(1);
    });

    it("moves the drawn frame with the field when the page shifts while it is shown", async () => {
      const title = block("blocks.bbb.title", new DOMRect(0, 100, 800, 50));

      hear("blocks.bbb.title", "field");
      expect(frameTop()).toBe("translate(-2px, 98px)");

      rects.set(title, new DOMRect(0, 160, 800, 50));
      window.dispatchEvent(new Event("scroll"));

      expect(frameTop()).toBe("translate(-2px, 158px)");
    });

    it("cancels the wait for the scroll when a new focus comes", async () => {
      scrollSmoothlyOver(SCROLL_MS);
      block("blocks.far.title", new DOMRect(0, 3200, 800, 50));
      const near = block("blocks.near.title", new DOMRect(0, 100, 800, 50));
      pinnedToWindow.add(near);

      hear("blocks.far.title");
      hear("blocks.near.title");
      await vi.advanceTimersByTimeAsync(SCROLL_MS - 1000);

      expect(frames()).toHaveLength(1);
      expect(document.querySelectorAll('[data-ve-layer="pulse"]')).toHaveLength(1);
    });
  });
});
