import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { FieldMatch, FieldTracker } from "../../src/client/overlay/fieldTracker";

import { LABEL_CLASS } from "../../src/client/overlay/constants";
import { createFieldTracker } from "../../src/client/overlay/fieldTracker";
import {
  DATA_VE_COLLECTION_ATTR,
  DATA_VE_DOC_ID_ATTR,
  DATA_VE_KIND_ATTR,
  DATA_VE_PATH_ATTR,
} from "../../src/shared/protocol";

import { markedText, markedTextNode } from "../support/markedData";
import { flushMutations } from "../support/time";

const stega = (visible: string, path = "title") =>
  markedText(visible, { collectionSlug: "page", docId: "1", kind: "collection", path });

const richTextNode = (visible: string) => markedTextNode(visible, "0.0", "abc123");

const renderRichText = (main: HTMLElement, text: string) => {
  const wrapper = document.createElement("div");
  wrapper.setAttribute(DATA_VE_PATH_ATTR, "content");
  wrapper.setAttribute(DATA_VE_COLLECTION_ATTR, "page");
  wrapper.setAttribute(DATA_VE_KIND_ATTR, "collection");
  wrapper.setAttribute(DATA_VE_DOC_ID_ATTR, "1");
  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  wrapper.append(paragraph);
  main.append(wrapper);
  return paragraph.firstChild as Text;
};

const render = (main: HTMLElement, text: string, tag = "h1") => {
  const element = document.createElement(tag);
  element.textContent = text;
  main.append(element);
  return element;
};

const kindOf = ({ richText }: FieldMatch) => (richText ? "rich text" : "field");

const nodesOf = (matches: readonly FieldMatch[]) => matches.map(({ textNode }) => textNode);

describe("createFieldTracker", () => {
  let main: HTMLElement;
  let heading: HTMLElement;
  let image: HTMLImageElement;
  let tracker: FieldTracker;

  const subscribe = () => {
    const listener = { onContentRemoved: vi.fn(), onFields: vi.fn(), onNodesReleased: vi.fn() };
    tracker.subscribe(listener);
    listener.onFields.mockClear();
    return listener;
  };

  const releasedNodes = (onNodesReleased: ReturnType<typeof subscribe>["onNodesReleased"]) =>
    onNodesReleased.mock.calls.map(([matches]) => nodesOf(matches));

  beforeEach(() => {
    document.body.innerHTML = "";
    main = document.createElement("main");
    document.body.append(main);
    heading = render(main, stega("Hello"));
    image = document.createElement("img");
    image.setAttribute("alt", stega("Logo", "logo"));
    main.append(image);
    tracker = createFieldTracker(main);
  });

  afterEach(() => {
    tracker.dispose();
  });

  it("strips the markers from text and attributes and puts them back when disposed", async () => {
    await flushMutations();

    expect([heading.textContent, image.getAttribute("alt")]).toEqual(["Hello", "Logo"]);

    tracker.dispose();

    expect([heading.textContent, image.getAttribute("alt")]).toEqual([
      stega("Hello"),
      stega("Logo", "logo"),
    ]);
  });

  it("hands the fields already on the page to a new subscriber", () => {
    const onFields = vi.fn();

    tracker.subscribe({ onFields });

    expect(onFields.mock.calls).toEqual([
      [
        main,
        [
          {
            textNode: heading.firstChild,
            holder: heading,
            path: "title",
            collectionSlug: "page",
            kind: "collection",
            docId: "1",
          },
        ],
      ],
    ]);
  });

  it("reports fields rendered later with the element that brought them", async () => {
    const { onFields } = subscribe();

    const subtitle = render(main, stega("World", "subtitle"));
    await flushMutations();

    expect(onFields.mock.calls).toEqual([
      [subtitle, [expect.objectContaining({ textNode: subtitle.firstChild, path: "subtitle" })]],
    ]);
  });

  it("releases a node and reports it again when it is rendered with new markers", async () => {
    const { onFields, onNodesReleased } = subscribe();
    const text = heading.firstChild as Text;

    text.textContent = stega("Hello again", "headline");
    await flushMutations();

    expect(heading.textContent).toBe("Hello again");
    expect(releasedNodes(onNodesReleased)).toEqual([[text]]);
    expect(onFields).toHaveBeenCalledWith(heading, [
      expect.objectContaining({ textNode: text, path: "headline" }),
    ]);
  });

  it("reports nothing again when it scans fields it already knows", async () => {
    renderRichText(main, richTextNode("Body"));
    await flushMutations();
    const { onFields } = subscribe();

    main.setAttribute(DATA_VE_KIND_ATTR, "collection");
    await flushMutations();

    expect(onFields.mock.calls).toEqual([[main, []]]);
  });

  it("stops reporting to a subscriber that left", async () => {
    const onFields = vi.fn();
    const unsubscribe = tracker.subscribe({ onFields });
    onFields.mockClear();

    unsubscribe();
    render(main, stega("World", "subtitle"));
    await flushMutations();

    expect(onFields).not.toHaveBeenCalled();
  });

  it("reports no field for text without a marker, also with zero-width characters", async () => {
    const { onFields } = subscribe();

    render(main, "Plain");
    const spaced = render(main, "Zero\u200Bwidth");
    await flushMutations();

    expect(onFields.mock.calls.flatMap(([, matches]) => matches)).toEqual([]);
    expect(spaced.textContent).toBe("Zero\u200Bwidth");
  });

  it("leaves markers inside script, style, noscript and template alone", async () => {
    const { onFields } = subscribe();
    const hidden = ["style", "noscript", "template"].map((tag) =>
      render(main, stega("Hidden"), tag)
    );
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.textContent = stega("Hidden");
    main.append(script);
    await flushMutations();

    expect(onFields.mock.calls.flatMap(([, matches]) => matches)).toEqual([]);
    expect([...hidden, script].map(({ textContent }) => textContent)).toEqual(
      Array.from({ length: 4 }, () => stega("Hidden"))
    );
  });

  it("strips markers from every attribute a value was rendered into", async () => {
    const link = document.createElement("a");
    link.setAttribute("href", `tel:${stega("+31 970", "phone")}`);
    link.setAttribute("id", stega("anchor", "anchor"));
    link.setAttribute("style", `--percent: ${stega("98", "value")};`);
    link.setAttribute("data-action", stega("basic", "plan"));
    link.setAttribute("aria-label", stega("Call us", "label"));
    main.append(link);
    await flushMutations();

    expect(
      ["href", "id", "style", "data-action", "aria-label"].map((attr) => link.getAttribute(attr))
    ).toEqual(["tel:+31 970", "anchor", "--percent: 98;", "basic", "Call us"]);
  });

  it("makes an image the edit target of the field its description comes from", async () => {
    const logo = document.createElement("img");
    logo.setAttribute("alt", stega("Logo", "logo"));
    main.append(logo);
    await flushMutations();

    expect(logo.getAttribute("data-ve-path")).toBe("logo");
    expect(logo.getAttribute("data-ve-collection")).toBe("page");
  });

  it("names the media an image of an upload field shows, until it stops", async () => {
    const photo = document.createElement("img");
    photo.setAttribute(
      "alt",
      markedText("Photo", {
        collectionSlug: "page",
        docId: "1",
        kind: "collection",
        path: "image",
        valueId: "9",
      })
    );
    main.append(photo);
    await flushMutations();

    expect(photo.getAttribute("data-ve-path")).toBe("image");
    expect(photo.getAttribute("data-ve-value-id")).toBe("9");
    expect(tracker.namesUploadOf(photo)).toBe(true);
    expect(tracker.namesUploadOf(image)).toBe(false);

    tracker.dispose();

    expect(photo.hasAttribute("data-ve-value-id")).toBe(false);
    expect(photo.hasAttribute("data-ve-path")).toBe(false);
  });

  it("leaves an image in an element the page marked around it to that element", async () => {
    const figure = document.createElement("figure");
    figure.setAttribute("data-ve-path", "cover");
    figure.setAttribute("data-ve-collection", "page");
    const photo = document.createElement("img");
    photo.setAttribute("alt", stega("Photo", "alt"));
    figure.append(photo);
    main.append(figure);
    await flushMutations();

    expect(photo.hasAttribute("data-ve-path")).toBe(false);
    expect(photo.getAttribute("alt")).toBe("Photo");
  });

  it("leaves an image that already names its field as it is", async () => {
    const photo = document.createElement("img");
    photo.setAttribute("data-ve-path", "gallery");
    photo.setAttribute("data-ve-collection", "page");
    photo.setAttribute("alt", stega("Photo", "alt"));
    main.append(photo);
    await flushMutations();

    expect(photo.getAttribute("data-ve-path")).toBe("gallery");
  });

  it("tells an element the page marked from one it marked itself", async () => {
    const photo = document.createElement("img");
    photo.setAttribute("data-ve-path", "image");
    photo.setAttribute("data-ve-collection", "page");
    main.append(photo);
    await flushMutations();

    expect(tracker.isIdentifiedByThePage(photo)).toBe(true);
    expect(tracker.isIdentifiedByThePage(image)).toBe(false);
    expect(tracker.isIdentifiedByThePage(heading)).toBe(false);
    expect(tracker.isIdentifiedByThePage(main)).toBe(false);
  });

  describe("a control whose text sits in elements its template indents", () => {
    const indented = (tag: string, inside: string) => {
      const control = document.createElement(tag);
      control.innerHTML = `
                <span class="roll__box">
                  <span data-text="Services">${inside}</span>
                </span>
              `;
      main.append(control);
      return control;
    };

    it.each(["a", "button"])(
      "takes the whole %s as the element that holds the text",
      async (tag) => {
        const control = indented(tag, stega("Services", "navItems.0.label"));
        await flushMutations();

        expect(control.getAttribute(DATA_VE_PATH_ATTR)).toBe("navItems.0.label");
        expect(control.getAttribute("data-ve-collection")).toBe("page");
      }
    );

    it("keeps an icon beside the text when the page renders the text again without its marker", async () => {
      const button = document.createElement("button");
      button.innerHTML = `
                <svg viewBox="0 0 16 16">
                  <path d="M0 0h16v16H0z"></path>
                </svg>
                ${stega("Save", "actions.0.label")}
              `;
      const listener = subscribe();
      main.append(button);
      await flushMutations();
      const matches = listener.onFields.mock.calls.flatMap(([, found]) => found as FieldMatch[]);
      const match = matches.find(({ textNode }) => button.contains(textNode))!;

      match.textNode.remove();
      await flushMutations();
      tracker.showTextInHolder(match, "Save now");

      expect(button.querySelector("svg")).not.toBeNull();
    });

    it("does not take a link that shows more text than the field, such as a badge", async () => {
      const control = indented("a", stega("Services", "navItems.0.label"));
      const badge = document.createElement("span");
      badge.textContent = "New";
      control.append(badge);
      await flushMutations();

      expect(control.hasAttribute(DATA_VE_PATH_ATTR)).toBe(false);
    });
  });

  describe("when the page renders an attribute again", () => {
    it("strips the markers of the new value", async () => {
      await flushMutations();

      image.setAttribute("alt", stega("New logo", "logo"));
      await flushMutations();

      expect(image.getAttribute("alt")).toBe("New logo");
    });

    it("puts the new value back when disposed, not the one it found first", async () => {
      image.setAttribute("alt", stega("New logo", "logo"));
      await flushMutations();

      tracker.dispose();

      expect(image.getAttribute("alt")).toBe(stega("New logo", "logo"));
    });

    it("makes the image the edit target of the field its new description comes from", async () => {
      image.setAttribute("alt", stega("Mark", "brand.mark"));
      await flushMutations();

      expect(image.getAttribute("data-ve-path")).toBe("brand.mark");

      tracker.dispose();

      expect(image.hasAttribute("data-ve-path")).toBe(false);
    });

    it("leaves a plain value the page wrote over a cleaned one when disposed", async () => {
      image.setAttribute("alt", "Written by the page");
      await flushMutations();

      tracker.dispose();

      expect(image.getAttribute("alt")).toBe("Written by the page");
    });
  });

  describe("when a node leaves the page", () => {
    it("releases it, puts its markers back and does not hand it to a later subscriber", async () => {
      const { onNodesReleased, onContentRemoved } = subscribe();
      const text = heading.firstChild;

      heading.remove();
      image.remove();
      await flushMutations();

      expect(releasedNodes(onNodesReleased)).toEqual([[text]]);
      expect(onContentRemoved).toHaveBeenCalledTimes(1);
      expect([heading.textContent, image.getAttribute("alt")]).toEqual([
        stega("Hello"),
        stega("Logo", "logo"),
      ]);
      expect(subscribe().onFields.mock.calls).toEqual([]);
    });

    it("does not hand it to a subscriber before it noticed", () => {
      const onFields = vi.fn();
      heading.remove();

      tracker.subscribe({ onFields });

      expect(onFields.mock.calls).toEqual([[main, []]]);
    });

    it("keeps it when it was only moved", async () => {
      const { onNodesReleased } = subscribe();

      heading.remove();
      main.append(heading);
      await flushMutations();

      expect(onNodesReleased).not.toHaveBeenCalled();
    });

    it("releases it when it is moved out of the element it watches", async () => {
      const { onNodesReleased } = subscribe();
      const text = heading.firstChild;

      document.body.append(heading);
      await flushMutations();

      expect(releasedNodes(onNodesReleased)).toEqual([[text]]);
      expect(heading.textContent).toBe(stega("Hello"));
    });

    it("finds it again when it comes back", async () => {
      heading.remove();
      await flushMutations();
      const { onFields } = subscribe();

      main.append(heading);
      await flushMutations();

      expect(heading.textContent).toBe("Hello");
      expect(onFields.mock.calls).toEqual([
        [heading, [expect.objectContaining({ textNode: heading.firstChild, path: "title" })]],
      ]);
    });

    it("tells subscribers that page content left, but not for its own label", async () => {
      const { onContentRemoved, onFields } = subscribe();
      const label = document.createElement("a");
      label.className = LABEL_CLASS;

      heading.append(label);
      await flushMutations();
      label.remove();
      await flushMutations();

      expect(onContentRemoved).not.toHaveBeenCalled();
      expect(onFields).not.toHaveBeenCalled();

      render(main, "Plain").remove();
      await flushMutations();

      expect(onContentRemoved).toHaveBeenCalledTimes(1);
    });
  });

  describe("when the page writes text without markers into a node", () => {
    let text: Text;

    beforeEach(async () => {
      text = heading.firstChild as Text;
      await flushMutations();
    });

    it("releases the node and leaves the text of the page in place", async () => {
      const { onNodesReleased } = subscribe();

      text.data = "hello-world";
      await flushMutations();

      expect(releasedNodes(onNodesReleased)).toEqual([[text]]);
      expect(subscribe().onFields.mock.calls).toEqual([]);

      heading.remove();
      await flushMutations();
      tracker.dispose();

      expect(heading.textContent).toBe("hello-world");
    });

    it("keeps the markers of a node it wrote a live value into", async () => {
      const { onNodesReleased } = subscribe();

      tracker.showText(text, "Hello!");
      await flushMutations();

      expect(heading.textContent).toBe("Hello!");
      expect(onNodesReleased).not.toHaveBeenCalled();

      tracker.dispose();

      expect(heading.textContent).toBe(stega("Hello"));
    });

    it("tells a write of the page apart from its own write of the same text", async () => {
      const { onNodesReleased } = subscribe();
      tracker.showText(text, "hello-world");
      await flushMutations();

      text.data = "hello-world";
      await flushMutations();

      expect(releasedNodes(onNodesReleased)).toEqual([[text]]);
    });

    describe.each([
      ["a narrow no-break space", "10\u202F%"],
      ["a joined emoji", "\u{1F469}\u200D\u{1F4BB}"],
    ])("with %s in a live value", (_name, value) => {
      it("keeps writing into the node and puts its markers back when disposed", async () => {
        const { onNodesReleased } = subscribe();

        tracker.showText(text, value);
        await flushMutations();
        tracker.showText(text, `${value}!`);
        await flushMutations();

        expect(heading.textContent).toBe(`${value}!`);
        expect(onNodesReleased).not.toHaveBeenCalled();

        tracker.dispose();

        expect(heading.textContent).toBe(stega("Hello"));
      });

      it("puts its markers back when the node leaves the page", async () => {
        tracker.showText(text, value);
        await flushMutations();

        heading.remove();
        await flushMutations();

        expect(heading.textContent).toBe(stega("Hello"));
      });

      it("releases the node when the page writes the same text afterwards", async () => {
        const { onNodesReleased } = subscribe();
        tracker.showText(text, value);
        await flushMutations();

        text.data = value;
        await flushMutations();

        expect(releasedNodes(onNodesReleased)).toEqual([[text]]);
      });
    });

    it("releases the node when the page writes zero-width characters without a marker into it", async () => {
      const { onNodesReleased } = subscribe();
      tracker.showText(text, "Hello!");

      text.data = "Zero\u200Bwidth";
      await flushMutations();

      expect(releasedNodes(onNodesReleased)).toEqual([[text]]);
    });

    it("writes nothing into a node it does not track", () => {
      const plain = render(main, "Plain").firstChild as Text;

      tracker.showText(plain, "Changed");

      expect(plain.data).toBe("Plain");
    });
  });

  describe("a text node of rich text the page renders an ordinary field into", () => {
    let textNode: Text;

    beforeEach(async () => {
      textNode = renderRichText(main, richTextNode("Body"));
      await flushMutations();
    });

    const reportsOf = () => {
      const reports: string[] = [];
      tracker.subscribe({
        onFields: (_root, matches) =>
          reports.push(...matches.map((match) => `${kindOf(match)} ${match.path}`)),
        onNodesReleased: (matches) =>
          reports.push(...matches.map((match) => `released ${kindOf(match)}`)),
      });
      return reports;
    };

    it("is released as a rich text node before it is reported as the field it shows now", async () => {
      const reports = reportsOf();

      expect(reports).toEqual(["field title", "rich text content"]);
      reports.length = 0;

      textNode.data = stega("Summary", "summary");
      await flushMutations();

      expect(reports).toEqual(["released rich text", "field summary"]);
      expect(reportsOf()).toEqual(["field title", "field summary"]);
    });
  });
});
