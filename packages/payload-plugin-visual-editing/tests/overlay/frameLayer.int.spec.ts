import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createOverlay } from "../../src/client/createOverlay";
import { DATA_VE_FRAME_ATTR } from "../../src/client/overlay/constants";
import { createFrameLayer } from "../../src/client/overlay/frameLayer";
import { shownOncePerFrame } from "../../src/client/overlay/targetSelector";

import { markedText } from "../support/markedData";
import { measuredPage } from "../support/measuredPage";
import { overlayCtx } from "../support/overlay";
import { zoomEveryElement, zoomNoElement } from "../support/zoom";

const PAGE_ZOOM = 1.25;

const framesOnPage = () => document.querySelectorAll<HTMLElement>(`[${DATA_VE_FRAME_ATTR}]`);

const everyTargetShown = () => shownOncePerFrame(() => true);

const markedHeading = (): HTMLElement => {
  const heading = document.createElement("h1");
  heading.textContent = markedText("Home", {
    collectionSlug: "page",
    docId: "1",
    kind: "collection",
    path: "title",
  });
  return heading;
};

describe("resting frames", () => {
  let main: HTMLElement;

  beforeEach(() => {
    document.body.innerHTML = "";
    main = document.createElement("main");
    main.append(markedHeading());
    document.body.append(main);
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("draws one frame per target in always mode, outside the page", () => {
    const overlay = createOverlay(main, () => overlayCtx({ mode: "always" }));

    expect(framesOnPage()).toHaveLength(1);
    expect(main.contains(framesOnPage()[0] ?? null)).toBe(false);

    overlay.dispose();
    expect(framesOnPage()).toHaveLength(0);
  });

  it("draws a frame where its target is drawn on a page the site zoomed", () => {
    zoomEveryElement(PAGE_ZOOM);
    const heading = main.querySelector("h1") as HTMLElement;
    const page = measuredPage({ boxes: [[heading, new DOMRect(500, 250, 400, 200)]] });

    const frames = createFrameLayer(main, everyTargetShown(), page);
    frames.add(heading);

    const frame = framesOnPage()[0] as HTMLElement;
    expect([frame.style.transform, frame.style.width, frame.style.height]).toEqual([
      "translate(398.5px, 198.5px)",
      "323px",
      "163px",
    ]);

    frames.dispose();
    zoomNoElement();
  });

  it("draws the frame around the glyphs of a heading whose line height is smaller than its text", () => {
    const heading = main.querySelector("h1") as HTMLElement;
    const page = measuredPage({
      boxes: [[heading, new DOMRect(0, 40, 400, 40)]],
      texts: [
        [heading.firstChild as Text, [new DOMRect(0, 20, 380, 30), new DOMRect(0, 50, 200, 40)]],
      ],
    });

    const frames = createFrameLayer(main, everyTargetShown(), page);
    frames.add(heading);

    const frame = framesOnPage()[0] as HTMLElement;
    expect([frame.style.transform, frame.style.width, frame.style.height]).toEqual([
      "translate(-1.5px, 18.5px)",
      "403px",
      "73px",
    ]);

    frames.dispose();
  });

  describe("when the page reveals its text later without changing its size", () => {
    const nextFrame = () => vi.advanceTimersByTimeAsync(20);

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
      vi.spyOn(main.querySelector("h1") as HTMLElement, "getBoundingClientRect").mockReturnValue(
        new DOMRect(0, 0, 400, 40)
      );
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it("shows the frame once a class or a style reveals the text", async () => {
      const heading = main.querySelector("h1") as HTMLElement;
      heading.style.opacity = "0";
      const overlay = createOverlay(main, () => overlayCtx({ mode: "always" }));
      const frame = framesOnPage()[0] as HTMLElement;
      const hiddenFirst = frame.style.display;

      heading.style.opacity = "1";
      await nextFrame();

      expect([hiddenFirst, frame.style.display]).toEqual(["none", "block"]);
      overlay.dispose();
    });

    it("hides the frame once a transition or an animation of the page ends", async () => {
      const overlay = createOverlay(main, () => overlayCtx({ mode: "always" }));
      const frame = framesOnPage()[0] as HTMLElement;
      const shownFirst = frame.style.display;
      const hiding = document.createElement("style");
      hiding.textContent = "h1 { visibility: hidden; }";
      document.head.append(hiding);

      main.querySelector("h1")?.dispatchEvent(new Event("transitionend", { bubbles: true }));
      await nextFrame();
      const afterTransition = frame.style.display;
      hiding.remove();
      main.querySelector("h1")?.dispatchEvent(new Event("animationend", { bubbles: true }));
      await nextFrame();

      expect([shownFirst, afterTransition, frame.style.display]).toEqual([
        "block",
        "none",
        "block",
      ]);
      overlay.dispose();
    });

    it("hides the frame of a text the page hides in the frame its visibility was read in", async () => {
      const heading = main.querySelector("h1") as HTMLElement;
      let isHeadingShown = true;
      const frames = createFrameLayer(
        main,
        shownOncePerFrame(() => isHeadingShown)
      );
      window.dispatchEvent(new Event("resize"));
      frames.add(heading);
      const frame = framesOnPage()[0] as HTMLElement;
      const shownFirst = frame.style.display;

      isHeadingShown = false;
      await nextFrame();

      expect([shownFirst, frame.style.display]).toEqual(["block", "none"]);
      frames.dispose();
    });

    describe("and the page restyles an element", () => {
      let readsOfTheHeading: () => number;

      beforeEach(() => {
        const heading = main.querySelector("h1") as HTMLElement;
        readsOfTheHeading = () => vi.mocked(heading.getBoundingClientRect).mock.calls.length;
      });

      it("leaves the frames where they are when the element neither holds nor sits in a framed text", async () => {
        const aside = document.createElement("aside");
        main.append(aside);
        const overlay = createOverlay(main, () => overlayCtx({ mode: "always" }));
        await nextFrame();
        const before = readsOfTheHeading();

        aside.className = "spinning";
        await nextFrame();

        expect(readsOfTheHeading()).toBe(before);
        overlay.dispose();
      });

      it("moves the frames when the element holds a framed text", async () => {
        const overlay = createOverlay(main, () => overlayCtx({ mode: "always" }));
        await nextFrame();
        const before = readsOfTheHeading();

        main.className = "shifted";
        await nextFrame();

        expect(readsOfTheHeading()).toBeGreaterThan(before);
        overlay.dispose();
      });
    });
  });

  describe("of a text in a collapsed part of the page, such as the answer of a closed question", () => {
    const COLLAPSED = new DOMRect(0, 300, 600, 0);
    let heading: HTMLElement;
    let answer: HTMLElement;
    let collapsible: HTMLElement;
    let clipsItsOverflow: boolean;

    const marked = (text: string, path: string) => {
      const paragraph = document.createElement("p");
      paragraph.textContent = markedText(text, {
        collectionSlug: "page",
        docId: "1",
        kind: "collection",
        path,
      });
      collapsible.append(paragraph);
      return paragraph;
    };

    const pageOf = (...framed: HTMLElement[]) => {
      const page = measuredPage({
        boxes: [
          [collapsible, COLLAPSED],
          [answer, new DOMRect(0, 300, 600, 48)],
          [heading, new DOMRect(0, 0, 400, 40)],
        ],
        styles: [
          [
            collapsible,
            clipsItsOverflow
              ? { overflowX: "hidden", overflowY: "hidden" }
              : { contain: "paint", overflowX: "visible", overflowY: "visible" },
          ],
        ],
      });
      const frames = createFrameLayer(main, everyTargetShown(), page);
      return { frames, page, show: () => [heading, ...framed].forEach(frames.add) };
    };

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
      heading = main.querySelector("h1") as HTMLElement;
      collapsible = document.createElement("div");
      main.append(collapsible);
      answer = marked("Yes, it is.", "faq.0.answer");
      clipsItsOverflow = true;
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    const nextFrame = () => vi.advanceTimersByTimeAsync(20);

    const shownFrames = () =>
      [...framesOnPage()].filter(({ style }) => style.display === "block").length;

    it("draws no frame while the part is collapsed, and draws it once the part opens", async () => {
      const { frames, page, show } = pageOf(answer);
      show();
      const shownWhileCollapsed = shownFrames();

      page.draw(collapsible, new DOMRect(0, 300, 600, 48));
      collapsible.className = "open";
      await nextFrame();

      expect([shownWhileCollapsed, shownFrames()]).toEqual([1, 2]);
      frames.dispose();
    });

    it("draws no frame while a part that contains its paint is collapsed", () => {
      clipsItsOverflow = false;
      const { frames, show } = pageOf(answer);

      show();

      expect(shownFrames()).toBe(1);
      frames.dispose();
    });

    it("measures a part that clips several framed texts once per redraw", async () => {
      const second = marked("No, it is not.", "faq.1.answer");
      const { frames, page, show } = pageOf(answer, second);
      page.draw(second, new DOMRect(0, 348, 600, 48));
      page.draw(collapsible, new DOMRect(0, 300, 600, 96));
      show();
      const measured = vi.spyOn(page, "boxOf");

      collapsible.className = "open";
      await nextFrame();

      expect(measured.mock.calls.filter(([element]) => element === collapsible)).toHaveLength(1);
      frames.dispose();
    });

    it("draws no frame of a target with no height of its own", () => {
      const { frames, page, show } = pageOf(answer);
      page.draw(answer, new DOMRect(0, 300, 600, 0));
      page.draw(collapsible, new DOMRect(0, 300, 600, 48));

      show();

      expect(shownFrames()).toBe(1);
      frames.dispose();
    });
  });

  it("draws no resting frames in hover mode", () => {
    const overlay = createOverlay(main, () => overlayCtx({ mode: "hover" }));

    expect(framesOnPage()).toHaveLength(0);

    overlay.dispose();
  });
});
