import { afterEach, describe, expect, it } from "vitest";

import { editableTextsIn } from "../../src/client/inlineEditing/richTextTwin";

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

describe("the texts of rendered rich text a click is counted in", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("leaves out the white space between blocks and a text hidden from readers, such as the permalink of a heading", () => {
    const texts = editableTextsIn(renderedArticle(), NO_TRACKED_LEAVES).map(({ data }) => data);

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
});
