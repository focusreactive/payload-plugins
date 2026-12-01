import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { RenderBlocks } from "@/blocks/RenderBlocks";
import type { Page } from "@/payload-types";

vi.mock("@/blocks/contentBlockComponents", () => ({
  renderContentBlock: (
    block: { id: string; blockType: string },
    index: number,
    rowAttrs: Record<string, string> | undefined
  ) => (
    <section key={index} {...rowAttrs} data-block={block.blockType}>
      {block.blockType}
    </section>
  ),
}));

vi.mock("@/blocks/GlobalSectionSlot/Component", () => ({
  GlobalSectionSlotBlockComponent: () => <div data-block="slot" />,
}));

type Blocks = Page["blocks"][0][];

const BLOCKS = [
  { blockType: "content", id: "shown" },
  { _hidden: true, blockType: "cardsGrid", id: "hidden" },
  { _hidden: false, blockType: "faq", id: "last" },
] as unknown as Blocks;

const ALL_HIDDEN = [{ _hidden: true, blockType: "faq", id: "only" }] as unknown as Blocks;

const EDITED = { collection: "page", id: 7 } as const;

const rendered = (blocks: Blocks, isEdited: boolean) => {
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(
    <RenderBlocks blocks={blocks} editedDocument={isEdited ? EDITED : undefined} />
  );
  return container;
};

describe("the hidden sections of a page", () => {
  it("are left out of the published page", () => {
    const page = rendered(BLOCKS, false);

    expect([...page.querySelectorAll("[data-block]")].map((el) => el.textContent)).toEqual([
      "content",
      "faq",
    ]);
    expect(page.textContent).not.toContain("Hidden section");
    expect(page.querySelector("[data-ve-row]")).toBeNull();
  });

  it("are a slim placeholder in the preview, in their place, marked as the hidden row they are", () => {
    const page = rendered(BLOCKS, true);

    const rows = [...page.querySelectorAll("[data-ve-row]")];
    expect(rows.map((row) => row.getAttribute("data-ve-row"))).toEqual(["shown", "hidden", "last"]);
    const [, placeholder] = rows;
    expect(placeholder?.hasAttribute("data-ve-row-hidden")).toBe(true);
    expect(placeholder?.getAttribute("data-ve-row-path")).toBe("blocks");
    expect(placeholder?.textContent).toBe("Hidden section: Cards Grid");
    expect(rows[0]?.hasAttribute("data-ve-row-hidden")).toBe(false);
    expect(rows[2]?.hasAttribute("data-ve-row-hidden")).toBe(false);
  });

  it("keep the element of the sections from looking empty in the preview when every section is hidden", () => {
    const page = rendered(ALL_HIDDEN, true);

    const sections = page.querySelector("[data-ve-rows]");
    expect(sections?.querySelectorAll("[data-ve-row]")).toHaveLength(1);
    expect(sections?.className).toBe("");
  });

  it("render nothing at all on a published page whose sections are all hidden", () => {
    expect(rendered(ALL_HIDDEN, false).innerHTML).toBe("");
  });
});
