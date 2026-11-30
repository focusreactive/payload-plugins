import { afterEach, describe, expect, it } from "vitest";

import { readPositionAtPoint } from "../../src/client/inlineEditing/readText";

const NO_TRACKED_LEAVES: ReadonlySet<Text> = new Set();

const renderedArticle = () => {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = `
        <h2 id="tldr">TL;DR <a class="hash-link" href="#tldr" aria-hidden="true">#</a></h2>
<ul>
<li>WordPress is an all-in-one CMS.</li>
<li>Cost sits in <strong>different</strong> places.</li>
</ul>
<p>A <em>short</em> note.</p>
      `;
  document.body.append(wrapper);
  return wrapper;
};

const clickedAt = (text: Text, offset: number) => {
  const range = document.createRange();
  range.setStart(text, offset);
  Object.assign(document, { caretRangeFromPoint: () => range });
};

const textsAClickIsCountedIn = (wrapper: HTMLElement): string[] => {
  const walker = document.createTreeWalker(wrapper, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  return texts
    .filter((text) => {
      clickedAt(text, 0);
      return readPositionAtPoint(wrapper, NO_TRACKED_LEAVES, { x: 0, y: 0 }) !== null;
    })
    .map(({ data }) => data);
};

describe("the texts of rendered rich text a click is counted in", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    Reflect.deleteProperty(document, "caretRangeFromPoint");
  });

  it("leaves out the white space between blocks and a text hidden from readers, such as the permalink of a heading", () => {
    const texts = textsAClickIsCountedIn(renderedArticle());

    expect(texts).toEqual([
      "TL;DR ",
      "WordPress is an all-in-one CMS.",
      "Cost sits in ",
      "different",
      " places.",
      "A ",
      "short",
      " note.",
    ]);
  });

  describe("the first click, on the text the site rendered", () => {
    afterEach(() => {
      Reflect.deleteProperty(document, "caretRangeFromPoint");
    });

    it("counts no space the site puts before the permalink of a heading, which the stored heading does not hold", () => {
      const wrapper = renderedArticle();
      const different = [...wrapper.querySelectorAll("strong")][0]!.firstChild as Text;
      clickedAt(different, 3);

      const position = readPositionAtPoint(wrapper, NO_TRACKED_LEAVES, { x: 0, y: 0 });

      expect(position?.offset).toBe(
        "TL;DR".length + "WordPress is an all-in-one CMS.".length + "Cost sits in ".length + 3
      );
    });

    it("counts a space between words that the site renders", () => {
      const wrapper = renderedArticle();
      const short = wrapper.querySelector("em")!.firstChild as Text;
      clickedAt(short, 0);

      const position = readPositionAtPoint(wrapper, NO_TRACKED_LEAVES, { x: 0, y: 0 });

      expect(position?.offset).toBe(
        [
          "TL;DR",
          "WordPress is an all-in-one CMS.",
          "Cost sits in ",
          "different",
          " places.",
          "A ",
        ].join("").length
      );
    });
  });
});
