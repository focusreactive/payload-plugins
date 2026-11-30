import { createEditor } from "lexical";
import { describe, expect, it } from "vitest";

import type { EditorNode } from "../../src/shared/richText/editorNodes";

import { OpaqueNode, showAs } from "../../src/client/inlineEditing/richText/opaqueNode";

const shownFor = (rendered: HTMLElement): HTMLElement => {
  const kept: EditorNode = { type: "upload" };
  showAs(kept, rendered);
  const editor = createEditor({
    nodes: [OpaqueNode],
    onError: (error) => {
      throw error;
    },
  });
  let shown: HTMLElement | null = null;
  editor.update(
    () => {
      shown = new OpaqueNode(kept, false).createDOM();
    },
    { discrete: true }
  );
  return shown as unknown as HTMLElement;
};

describe("a node of rich text shown as the copy of what the site rendered for it", () => {
  it("keeps the copy within the width of the edited text, so a wide image does not run out of it", () => {
    const rendered = document.createElement("div");
    rendered.style.width = "fit-content";
    rendered.append(document.createElement("img"));

    const shown = shownFor(rendered);
    const copy = shown.firstElementChild as HTMLElement;

    expect(shown.style.maxWidth).toBe("100%");
    expect([copy.style.maxWidth, copy.style.boxSizing]).toEqual(["100%", "border-box"]);
    expect(copy.style.width).toBe("fit-content");
  });

  it("keeps a width limit and a box sizing the site gave the copy", () => {
    const rendered = document.createElement("figure");
    Object.assign(rendered.style, { boxSizing: "content-box", maxWidth: "320px" });

    const copy = shownFor(rendered).firstElementChild as HTMLElement;

    expect([copy.style.maxWidth, copy.style.boxSizing]).toEqual(["320px", "content-box"]);
  });
});
