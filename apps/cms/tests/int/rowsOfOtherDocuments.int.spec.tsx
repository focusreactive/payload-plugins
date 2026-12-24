import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { GlobalBlockContent } from "@/blocks/GlobalSectionSlot/GlobalBlockRenderer";
import { Footer } from "@/collections/Footer/Component";
import { Header } from "@/collections/Header/Component";
import type { Footer as FooterData, GlobalBlock, Header as HeaderData } from "@/payload-types";

vi.mock("@/lib/utils/resolveLocale", () => ({ resolveLocale: () => Promise.resolve("en") }));

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

vi.mock("next/headers", () => ({ draftMode: () => Promise.resolve({ isEnabled: true }) }));

vi.mock("@/dal", () => ({ PAGE_RENDER_DEPTH: 2, getPayloadClient: vi.fn() }));

vi.mock("@/blocks/contentBlockComponents", () => ({
  renderContentBlock: (
    block: { blockType: string },
    key: string,
    rowAttrs: Record<string, string> | undefined,
    editedRows: { document: object; path: string } | undefined
  ) => (
    <section
      key={key}
      {...rowAttrs}
      data-block={block.blockType}
      data-edited-rows={editedRows ? JSON.stringify(editedRows) : undefined}
    />
  ),
}));

const custom = (label: string) => ({ label, newTab: false, type: "custom", url: "#" });

const FOOTER = {
  id: 4,
  legalLinks: [
    { id: "privacy", link: custom("Privacy") },
    { id: "terms", link: custom("Terms") },
  ],
  linkGroups: [
    {
      id: "product",
      label: "Product",
      links: [
        { id: "features", link: custom("Features") },
        { id: "pricing", link: custom("Pricing") },
      ],
    },
    { id: "company", label: "Company", links: [{ id: "about", link: custom("About") }] },
  ],
  name: "Site",
  socialLinks: [
    { id: "github", link: { newTab: true, type: "custom", url: "#" }, platform: "github" },
  ],
} as unknown as FooterData;

const HEADER = {
  actions: [{ id: "start", link: { ...custom("Start"), appearance: "default" } }],
  id: 9,
  name: "Site",
  navItems: [
    { id: "blog", label: "Blog", link: custom("Blog"), type: "link" },
    {
      dropdown: { links: [{ id: "docs", link: custom("Docs"), title: "Docs" }] },
      id: "more",
      label: "More",
      type: "dropdown",
    },
  ],
} as unknown as HeaderData;

const GLOBAL_BLOCK = {
  block: [
    { _hidden: true, blockType: "faq", id: "first" },
    { blockType: "stats", id: "shown" },
  ],
  id: 12,
} as unknown as GlobalBlock;

const pageOf = (rendered: React.ReactNode) => {
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(rendered);
  return container;
};

type MarkedRow = {
  collection: string | null;
  docId: string | null;
  path: string | null;
  row: string | null;
};

const rowsIn = (page: Element): MarkedRow[] =>
  [...page.querySelectorAll("[data-ve-row]")].map((row) => ({
    collection: row.getAttribute("data-ve-row-collection"),
    docId: row.getAttribute("data-ve-row-doc-id"),
    path: row.getAttribute("data-ve-row-path"),
    row: row.getAttribute("data-ve-row"),
  }));

const rowOf = (collection: string, docId: string, path: string, row: string): MarkedRow => ({
  collection,
  docId,
  path,
  row,
});

describe("the rows a page shows of the documents around its own", () => {
  it("are marked in the footer of the preview: its columns, their links, the legal links and the social links that hold no text", async () => {
    const footer = pageOf(await Footer({ data: FOOTER, editable: true }));

    const ofTheFooter = (path: string, row: string) => rowOf("footer", "4", path, row);
    expect(rowsIn(footer)).toEqual([
      ofTheFooter("linkGroups", "product"),
      ofTheFooter("linkGroups.0.links", "features"),
      ofTheFooter("linkGroups.0.links", "pricing"),
      ofTheFooter("linkGroups", "company"),
      ofTheFooter("linkGroups.1.links", "about"),
      ofTheFooter("legalLinks", "privacy"),
      ofTheFooter("legalLinks", "terms"),
      ofTheFooter("socialLinks", "github"),
    ]);
    expect(footer.querySelector('[data-ve-row="github"]')?.textContent).toBe("");
    expect(
      ["product", "features", "about"].map((row) =>
        footer.querySelector(`[data-ve-row="${row}"]`)?.getAttribute("data-ve-row-key")
      )
    ).toEqual([null, "linkGroups.product.links", "linkGroups.company.links"]);
  });

  it("are marked in the header of the preview: its navigation items and its buttons, on the wide and on the narrow layout", async () => {
    const header = pageOf(await Header({ data: HEADER, disableActive: true, editable: true }));

    const marked = rowsIn(header);
    const ofTheHeader = (path: string, row: string) => rowOf("header", "9", path, row);
    expect(marked.filter(({ row }) => row === "blog")).toEqual([
      ofTheHeader("navItems", "blog"),
      ofTheHeader("navItems", "blog"),
    ]);
    expect(marked.filter(({ row }) => row === "more")).toEqual([
      ofTheHeader("navItems", "more"),
      ofTheHeader("navItems", "more"),
    ]);
    expect(marked.filter(({ row }) => row === "start")).toEqual([
      ofTheHeader("actions", "start"),
      ofTheHeader("actions", "start"),
    ]);
  });

  it("are not marked on the published page", async () => {
    expect(rowsIn(pageOf(await Footer({ data: FOOTER })))).toEqual([]);
    expect(rowsIn(pageOf(await Header({ data: HEADER, disableActive: true })))).toEqual([]);
  });

  it("are the rows of the global section itself for the section it shows, at the place that section has among its blocks", () => {
    const edited = pageOf(<GlobalBlockContent editable globalBlock={GLOBAL_BLOCK} />);
    const published = pageOf(<GlobalBlockContent globalBlock={GLOBAL_BLOCK} />);

    const section = edited.querySelector('[data-block="stats"]');
    expect(JSON.parse(section?.getAttribute("data-edited-rows") ?? "null")).toEqual({
      document: { collection: "globalBlock", id: 12 },
      key: "block.shown",
      path: "block.1",
    });
    expect(published.querySelector("[data-block]")?.hasAttribute("data-edited-rows")).toBe(false);
  });
});
