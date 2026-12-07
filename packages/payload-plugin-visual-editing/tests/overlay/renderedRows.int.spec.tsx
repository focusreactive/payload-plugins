import { act, createContext, useContext } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { RenderRow, RowRenderer, RowToRender } from "../../src/client/rows/rowRenderer";

import { useRenderedRows } from "../../src/client/react/useRenderedRows";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const Theme = createContext("plain");

const CARDS: RowToRender = {
  blockType: "cards",
  collectionSlug: "pages",
  docId: "7",
  kind: "collection",
  path: "layout",
};

function Themed({ children }: { children: string }) {
  return <p data-theme={useContext(Theme)}>{children}</p>;
}

let renderer: RowRenderer | null = null;

function Site({ renderRow }: { renderRow?: RenderRow<React.ReactNode> }) {
  const { portals, rowRenderer } = useRenderedRows(renderRow);
  renderer = rowRenderer;
  return <Theme.Provider value="dark">{portals}</Theme.Provider>;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  renderer = null;
});

describe("rows a React site renders for a placeholder", () => {
  it("are shown in the placeholder within the site's own tree, and unmounted with it", async () => {
    const placeholder = document.createElement("div");
    document.body.append(placeholder);
    act(() =>
      root.render(<Site renderRow={async (row) => <Themed>{row.blockType ?? ""}</Themed>} />)
    );

    await act(async () => {
      renderer?.fill(placeholder, CARDS);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(placeholder.querySelector("p")?.outerHTML).toBe('<p data-theme="dark">cards</p>');
    expect(placeholder.textContent).toBe("cards");
    act(() => renderer?.release(placeholder));
    expect(placeholder.textContent).toBe("");
    placeholder.remove();
  });

  it("are left to the placeholder when the site gives no renderer", () => {
    act(() => root.render(<Site />));

    expect(renderer).toBeNull();
  });
});
