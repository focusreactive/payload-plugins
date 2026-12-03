import type { MockInstance } from "vitest";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Overlay } from "../../src/client/createOverlay";
import type { VeIdentity } from "../../src/shared/shared";

import { createOverlay } from "../../src/client/createOverlay";
import { VE_FIELD_EDIT_PATH } from "../../src/shared/protocol";
import { toStegaPayload } from "../../src/shared/shared";
import { leadingWhitespaceCountOf } from "../../src/shared/shownValue";
import { withMarker } from "../../src/shared/stegaText";

import { markedText } from "../support/markedData";
import { click, overlayCtx } from "../support/overlay";
import { flushMutations } from "../support/time";

const PAGE = { collectionSlug: "page", docId: "1", kind: "collection" } as const;

const TITLE: VeIdentity = { ...PAGE, path: "title" };

const markedWithoutItsLength = (value: string, identity: VeIdentity = TITLE) =>
  withMarker(
    value,
    toStegaPayload(identity, { leadingWhitespace: leadingWhitespaceCountOf(value) })
  );

const ACCENT = /\*([^*]+)\*/gu;

const accentedPartsOf = (text: string): { accent: boolean; text: string }[] => {
  const parts: { accent: boolean; text: string }[] = [];
  let last = 0;
  for (const found of text.matchAll(ACCENT)) {
    if (found.index > last) parts.push({ accent: false, text: text.slice(last, found.index) });
    parts.push({ accent: true, text: found[1] ?? "" });
    last = found.index + found[0].length;
  }
  if (last < text.length) parts.push({ accent: false, text: text.slice(last) });
  return parts;
};

const headingWithAccents = (marked: string): HTMLHeadingElement => {
  const heading = document.createElement("h2");
  heading.append(
    ...accentedPartsOf(marked).map(({ accent, text }) => {
      const part = document.createElement(accent ? "em" : "span");
      part.textContent = text;
      return part;
    })
  );
  return heading;
};

const shownIn = (tag: string, text: string) => {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
};

const typeAndCommit = (element: HTMLElement, text: string) => {
  const textNode = Array.from(element.childNodes).find((node) => node instanceof Text);
  if (textNode instanceof Text) textNode.data = text;
  element.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
  element.dispatchEvent(
    new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Enter" })
  );
};

describe("a value the page shows only part of in the element clicked", () => {
  let main: HTMLElement;
  let overlay: Overlay | undefined;
  let open: MockInstance<typeof window.open>;
  let fetchEndpoint: ReturnType<typeof vi.fn>;

  const sentToEndpoint = () =>
    fetchEndpoint.mock.calls.filter(([url]) => String(url).endsWith(VE_FIELD_EDIT_PATH));

  const editableElements = () => main.querySelectorAll("[contenteditable]");

  const start = () => {
    overlay = createOverlay(main, () =>
      overlayCtx({
        inlineEditing: true,
        instantPreview: true,
        mode: "hover",
        payloadApi: "https://cms.example.com/api",
      })
    );
  };

  const show = (...elements: HTMLElement[]) => {
    main.append(...elements);
    start();
  };

  beforeEach(() => {
    document.body.innerHTML = "";
    main = document.createElement("main");
    document.body.append(main);
    fetchEndpoint = vi.fn(() =>
      Promise.resolve({ json: () => Promise.resolve({ saved: true }), ok: true } as Response)
    );
    vi.stubGlobal("fetch", fetchEndpoint);
    open = vi.spyOn(window, "open").mockImplementation(() => null);
  });

  afterEach(() => {
    overlay?.dispose();
    overlay = undefined;
    open.mockRestore();
    vi.unstubAllGlobals();
  });

  it("opens the field in the admin when the marker is left alone in an element after the accented words", () => {
    const heading = headingWithAccents(markedText("Start shipping *in rhythm.*", TITLE));
    show(heading);
    const markerOnly = heading.lastElementChild as HTMLElement;

    click(markerOnly);

    expect(editableElements()).toHaveLength(0);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("edits nothing and saves nothing in an element that shows only the full stop the marker follows", async () => {
    const heading = headingWithAccents(markedText("Every campaign on *one calendar*.", TITLE));
    show(heading);
    const fullStop = heading.lastElementChild as HTMLElement;

    click(fullStop);
    typeAndCommit(fullStop, "Typed");
    await flushMutations();

    expect(fullStop.hasAttribute("contenteditable")).toBe(false);
    expect(open).toHaveBeenCalledTimes(1);
    expect(sentToEndpoint()).toEqual([]);
  });

  it("opens in the admin a value the template renders with other text in the same text node", () => {
    const footer = shownIn("p", `© ${markedText("Example Inc.", { ...PAGE, path: "company" })}`);
    show(footer);

    click(footer);

    expect(footer.hasAttribute("contenteditable")).toBe(false);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("joins no split of a text that showed only part of the value, and saves nothing", async () => {
    const heading = shownIn(
      "h2",
      markedText("Every campaign.", TITLE).slice("Every campaign".length)
    );
    show(heading);
    const piece = document.createElement("div");
    piece.textContent = ".";
    heading.replaceChildren(piece);
    await flushMutations();

    click(piece);
    await flushMutations();

    expect(heading.hasAttribute("contenteditable")).toBe(false);
    expect(heading.firstChild).toBe(piece);
    expect(open).toHaveBeenCalledTimes(1);
    expect(sentToEndpoint()).toEqual([]);
  });

  it("is edited in place as before when its marker was written without the length of the value", () => {
    const heading = headingWithAccents(markedWithoutItsLength("Every campaign on *one calendar*."));
    show(heading);
    const fullStop = heading.lastElementChild as HTMLElement;

    click(fullStop);

    expect(fullStop.getAttribute("contenteditable")).toBe("true");
    expect(open).not.toHaveBeenCalled();
  });

  describe("unlike a value shown whole", () => {
    it("edits a value the template indents", () => {
      const heading = shownIn("h1", `\n      ${markedText("How We Deliver", TITLE)}\n    `);
      show(heading);

      click(heading);

      expect(heading.getAttribute("contenteditable")).toBe("true");
      expect(open).not.toHaveBeenCalled();
    });

    it("edits a value that starts with whitespace of its own inside an indenting template", () => {
      const heading = shownIn("h1", `\n  ${markedText("  Indented", TITLE)}\n`);
      show(heading);

      click(heading);

      expect(heading.getAttribute("contenteditable")).toBe("true");
      expect(open).not.toHaveBeenCalled();
    });

    it("edits a value beside an icon", () => {
      const link = document.createElement("a");
      link.href = "/more";
      link.append(
        document.createElementNS("http://www.w3.org/2000/svg", "svg"),
        markedText(" Read more", { ...PAGE, path: "label" })
      );
      show(link);

      click(link);

      expect(link.getAttribute("contenteditable")).toBe("true");
      expect(open).not.toHaveBeenCalled();
    });

    it("edits a value of several lines whose line breaks the browser read as one character each", () => {
      const summary = { ...PAGE, multiline: true as const, path: "summary" };
      const paragraph = document.createElement("p");
      paragraph.innerHTML = markedText("Two\r\nlines\rof text", summary);
      show(paragraph);

      click(paragraph);

      expect(paragraph.textContent).toBe("Two\nlines\nof text");
      expect(paragraph.getAttribute("contenteditable")).toBe("true");
      expect(open).not.toHaveBeenCalled();
    });

    it("edits a split of a text that showed the whole value", async () => {
      const heading = shownIn("h2", markedText("Every campaign.", TITLE));
      show(heading);
      const words = ["Every", " ", "campaign."].map((word) => {
        const piece = document.createElement("div");
        piece.textContent = word;
        return piece;
      });
      heading.replaceChildren(...words);
      await flushMutations();

      click(words[0] as HTMLElement);

      expect(heading.getAttribute("contenteditable")).toBe("true");
      expect(open).not.toHaveBeenCalled();
    });
  });
});
