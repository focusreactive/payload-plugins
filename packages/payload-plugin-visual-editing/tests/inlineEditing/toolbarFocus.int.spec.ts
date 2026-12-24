import { afterEach, describe, expect, it, vi } from "vitest";

import type { EditorSelection } from "../../src/client/inlineEditing/richText/pageEditor";

import { createToolbar } from "../../src/client/inlineEditing/richText/toolbar";

const FORMATS = { hasLinks: true, hasQuotes: false, headings: [], lists: [], textFormats: 1 };

const NO_TEXT_FORMATS = {
  bold: false,
  code: false,
  italic: false,
  strikethrough: false,
  subscript: false,
  superscript: false,
  underline: false,
};

const selection = (hasText: boolean): EditorSelection => ({
  formats: { block: null, link: null, textFormats: NO_TEXT_FORMATS },
  hasRange: true,
  hasText,
});

describe("the focus of the formatting toolbar", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("moves to another enabled control when the focused link button gets disabled", () => {
    const toolbar = createToolbar(
      document,
      FORMATS,
      { link: () => null, selection: () => new DOMRect(0, 0, 10, 10) },
      {
        onBlockType: vi.fn(),
        onBlocksShown: vi.fn(),
        onFormat: vi.fn(),
        onLink: vi.fn(),
        onPopoverClosed: vi.fn(),
      }
    );
    const shadow = toolbar.host.shadowRoot as ShadowRoot;
    const linkButton = shadow.querySelector<HTMLButtonElement>('[data-action="link"]');
    toolbar.show(selection(true));
    linkButton?.focus();
    expect(shadow.activeElement).toBe(linkButton);

    toolbar.show(selection(false));

    expect(linkButton?.disabled).toBe(true);
    expect(shadow.activeElement).not.toBeNull();
    expect(shadow.activeElement).not.toBe(linkButton);
    toolbar.remove();
  });
});
