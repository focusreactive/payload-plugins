import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { Footer } from "@/collections/Footer/Component";
import { Header } from "@/collections/Header/Component";
import { EMPTY_LINK_LABEL } from "@/lib/visualEditing/emptyLink";
import type { Footer as FooterType, Header as HeaderType } from "@/payload-types";

vi.mock("@/lib/utils/resolveLocale", () => ({ resolveLocale: async () => "en" }));

const FOOTER = {
  id: 1,
  legalLinks: [
    { id: "kept", link: { label: "Privacy", type: "custom", url: "/privacy" } },
    { id: "added", link: { label: "", type: "custom", url: "" } },
  ],
  linkGroups: [
    {
      id: "group",
      label: "Product",
      links: [{ id: "new-link", link: { label: "", type: "reference" } }],
    },
  ],
  name: "Site",
} as unknown as FooterType;

const rendered = async (editable: boolean) => {
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(
    (await Footer({ data: FOOTER, editable })) as React.ReactElement
  );
  return container;
};

describe("a link row added to the footer before it has an address", () => {
  it("is shown while the footer is edited, named and marked as its row, so it can be filled in, moved or removed", async () => {
    const footer = await rendered(true);
    const added = footer.querySelector('[data-ve-row="added"]');
    const inTheGroup = footer.querySelector('[data-ve-row="new-link"]');

    expect(added?.textContent).toContain(EMPTY_LINK_LABEL);
    expect(inTheGroup?.textContent).toContain(EMPTY_LINK_LABEL);
  });

  it("is left out of the published footer", async () => {
    const footer = await rendered(false);

    expect(footer.textContent).toContain("Privacy");
    expect(footer.textContent).not.toContain(EMPTY_LINK_LABEL);
  });
});

const HEADER = {
  actions: [{ id: "new-action", link: { label: "", type: "custom", url: "" } }],
  id: 1,
  name: "Site",
  navItems: [
    { id: "new-item", label: "", link: { type: "reference" }, type: "link" },
    {
      dropdown: {
        links: [{ id: "new-dropdown-link", link: { type: "custom", url: "" }, title: "" }],
      },
      id: "menu",
      label: "Product",
      type: "dropdown",
    },
  ],
} as unknown as HeaderType;

type HeaderShown = {
  props: {
    actions: { label: string; rowAttrs?: object }[];
    navItems: { label: string; links?: { label: string }[]; rowAttrs?: object }[];
  };
};

const headerOf = async (editable: boolean) =>
  ((await Header({ data: HEADER, editable })) as unknown as HeaderShown).props;

describe("a link row added to the header before it has an address", () => {
  it("is kept with its row while the header is edited, named so it can be found", async () => {
    const { actions, navItems } = await headerOf(true);

    expect(navItems.map(({ label }) => label)).toEqual([EMPTY_LINK_LABEL, "Product"]);
    expect(navItems[0]?.rowAttrs).toBeDefined();
    expect(navItems[1]?.links?.map(({ label }) => label)).toEqual([EMPTY_LINK_LABEL]);
    expect(actions.map(({ label }) => label)).toEqual([EMPTY_LINK_LABEL]);
  });

  it("is left out of the published header", async () => {
    const { actions, navItems } = await headerOf(false);

    expect(navItems.map(({ label }) => label)).toEqual(["Product"]);
    expect(navItems[0]?.links).toEqual([]);
    expect(actions).toEqual([]);
  });
});
