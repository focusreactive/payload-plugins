import { describe, expect, it, vi } from "vitest";

import type { RowToRender } from "../../src/client/rows/rowRenderer";

import { FORESEEN_MOVE_MS } from "../../src/client/rows/foreseenRows";

import {
  createRowRenderer,
  inTheLocaleOf,
  RENDERED_ROW_KEPT_MS,
} from "../../src/client/rows/rowRenderer";

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

const nextFrames = () =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

const PLACEHOLDER_HEIGHT = 240;

const RENDERED_HEIGHT = 600;

const drawnPlaceholder = () => {
  const element = placeholder();
  element.getBoundingClientRect = () =>
    new DOMRect(0, 0, 800, element.textContent === "Cards" ? PLACEHOLDER_HEIGHT : RENDERED_HEIGHT);
  return element;
};

const CARDS: RowToRender = {
  blockType: "cards",
  collectionSlug: "pages",
  docId: "7",
  kind: "collection",
  path: "layout",
};

const placeholder = () => {
  const element = document.createElement("div");
  element.setAttribute("style", "height: 60px");
  element.textContent = "Cards";
  return element;
};

const showHtml = (into: HTMLElement, html: string, shown: () => void) => {
  into.insertAdjacentHTML("beforeend", html);
  shown();
  return () => into.replaceChildren();
};

describe("rows the site renders for the editor before they are added", () => {
  it("renders a block once while it is kept, for the hover and the add alike", async () => {
    const render = vi.fn(async (row: RowToRender) => `<p>${row.blockType}</p>`);
    const renderer = createRowRenderer(render, showHtml);
    const into = placeholder();

    renderer.prefetch(CARDS);
    renderer.fill(into, CARDS);
    await settled();

    expect(render).toHaveBeenCalledTimes(1);
    expect(into.textContent).toBe("cards");
    expect(into.hasAttribute("style")).toBe(false);
  });

  it("renders again once a block was kept too long or for another template", async () => {
    let now = 0;
    const render = vi.fn(async () => "<p>row</p>");
    const renderer = createRowRenderer(render, showHtml, () => now);

    renderer.prefetch(CARDS);
    renderer.prefetch({ ...CARDS, templateId: "t1" });
    now += RENDERED_ROW_KEPT_MS;
    renderer.prefetch(CARDS);

    expect(render).toHaveBeenCalledTimes(3);
  });

  it("asks the site only for the field and the block, not for what the page knows of its rows", () => {
    const render = vi.fn(async () => null);
    const renderer = createRowRenderer(render, showHtml);

    renderer.prefetch({
      ...CARDS,
      root: document.createElement("section"),
      rowId: "a",
    } as RowToRender);

    expect(render).toHaveBeenCalledWith(CARDS);
  });

  it("keeps the placeholder when the site renders nothing or fails, and tries again later", async () => {
    const render = vi
      .fn<(row: RowToRender) => Promise<string | null>>()
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue("<p>cards</p>");
    const renderer = createRowRenderer(render, showHtml);
    const into = placeholder();

    renderer.fill(into, CARDS);
    await settled();
    renderer.fill(into, CARDS);
    await settled();

    expect(into.textContent).toBe("Cards");
    expect(into.getAttribute("style")).toBe("height: 60px");
    renderer.fill(into, CARDS);
    await settled();
    expect(into.querySelector("p")?.textContent).toBe("cards");
  });

  it("leaves a placeholder released before the row is rendered, and unmounts a shown row", async () => {
    const render = vi.fn(async () => "<p>cards</p>");
    const unmount = vi.fn();
    const renderer = createRowRenderer(render, (into: HTMLElement, html: string, shown) => {
      into.insertAdjacentHTML("beforeend", html);
      shown();
      return unmount;
    });
    const released = placeholder();
    const shown = placeholder();

    renderer.fill(released, CARDS);
    renderer.release(released);
    renderer.fill(shown, CARDS);
    await settled();
    renderer.release(shown);

    expect(released.textContent).toBe("Cards");
    expect(unmount).toHaveBeenCalledTimes(1);
  });

  it("keeps the placeholder as it is until the rendered row is mounted, then swaps them at once", async () => {
    let mount: () => void = () => undefined;
    const renderer = createRowRenderer(
      async () => "<p>cards</p>",
      (into: HTMLElement, html: string, shown) => {
        mount = () => {
          into.insertAdjacentHTML("beforeend", html);
          shown();
        };
        return () => into.replaceChildren();
      }
    );
    const into = placeholder();

    renderer.fill(into, CARDS);
    await settled();

    expect(into.textContent).toBe("Cards");
    expect(into.getAttribute("style")).toBe("height: 60px");
    mount();
    expect(into.textContent).toBe("cards");
    expect(into.hasAttribute("style")).toBe(false);
  });

  it("grows the rendered row from the height of the placeholder instead of jumping to its own", async () => {
    const renderer = createRowRenderer(async () => "<p>cards</p>", showHtml);
    const into = drawnPlaceholder();

    renderer.fill(into, CARDS);
    await settled();

    expect(into.style.height).toBe(`${PLACEHOLDER_HEIGHT}px`);
    expect(into.style.overflow).toBe("hidden");

    await nextFrames();

    expect(into.style.height).toBe(`${RENDERED_HEIGHT}px`);
    expect(into.style.transition).toContain("height");

    await new Promise((resolve) => setTimeout(resolve, FORESEEN_MOVE_MS));

    expect(into.hasAttribute("style")).toBe(false);
  });

  it("shows the rendered row at its own height at once for a reader who asks for reduced motion", async () => {
    vi.stubGlobal(
      "matchMedia",
      (query: string) =>
        ({ matches: query === "(prefers-reduced-motion: reduce)" }) as MediaQueryList
    );
    const renderer = createRowRenderer(async () => "<p>cards</p>", showHtml);
    const into = drawnPlaceholder();

    renderer.fill(into, CARDS);
    await settled();

    vi.unstubAllGlobals();

    expect(into.hasAttribute("style")).toBe(false);
  });

  it("stops growing a row whose placeholder is released", async () => {
    const renderer = createRowRenderer(async () => "<p>cards</p>", showHtml);
    const into = drawnPlaceholder();

    renderer.fill(into, CARDS);
    await settled();
    renderer.release(into);

    expect(into.hasAttribute("style")).toBe(false);
  });

  it("renders a row in the locale the page is read in", () => {
    const render = vi.fn(async () => null);
    const renderer = inTheLocaleOf(createRowRenderer(render, showHtml), () => "de");

    renderer?.prefetch(CARDS);

    expect(render).toHaveBeenCalledWith({ ...CARDS, locale: "de" });
    expect(inTheLocaleOf(null, () => "de")).toBeNull();
  });
});
