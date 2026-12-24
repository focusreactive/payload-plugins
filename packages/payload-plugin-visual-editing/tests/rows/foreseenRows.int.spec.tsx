import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type FieldTracker, createFieldTracker } from "../../src/client/overlay/fieldTracker";
import {
  type ForeseenRows,
  type LayoutOf,
  createForeseenRows,
  DATA_VE_FORESEEN_ATTR,
  DATA_VE_FORESEEN_GROW_ATTR,
  DATA_VE_FORESEEN_MOVE_ATTR,
  DATA_VE_GHOST_ATTR,
  FORESEEN_GONE,
  FORESEEN_HIDDEN,
  FORESEEN_KEPT_MS,
  FORESEEN_MOVE_MS,
  FORESEEN_SHOWN,
} from "../../src/client/rows/foreseenRows";
import { type RowTargets, createRowTargets } from "../../src/client/rows/rowTargets";
import { type VeRowOptions, DATA_VE_ROW_ATTR } from "../../src/shared/protocol";

import { applyVisualEditingRow, visualEditingRow } from "../../src/client/visualEditingRow";
import { rowsFieldAddressOf } from "../../src/shared/rowOperation";

import { markedText } from "../support/markedData";
import { flushMutations, waitFor } from "../support/time";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const PAGE = { collectionSlug: "pages", docId: "7", kind: "collection" } as const;

const OWNER = { collection: "pages", id: "7" };

const LAYOUT = { ...PAGE, path: "layout" };

const HEIGHTS: Record<string, number> = { a: 100, b: 50, c: 200, d: 80, n: 300 };

const GHOST_HEIGHT = 60;

const OPTIONS: VeRowOptions = {
  addsRows: true,
  blocks: [],
  canUpdate: true,
  hidableRowIds: ["a", "b", "c"],
  hiddenRowIds: [],
  isSortable: true,
  kind: "blocks",
  maxRows: null,
  minRows: 0,
  readOnly: false,
  rowIds: ["a", "b", "c"],
};

const heightOf = (element: HTMLElement): number =>
  HEIGHTS[element.getAttribute(DATA_VE_ROW_ATTR) ?? ""] ?? GHOST_HEIGHT;

const isLaidOut = (element: Element): boolean =>
  element.getAttribute(DATA_VE_FORESEEN_ATTR) !== FORESEEN_GONE;

const stackedLayout: LayoutOf = (element) => {
  const siblings = [...(element.parentElement?.children ?? [])].filter(
    (sibling): sibling is HTMLElement => sibling instanceof HTMLElement && isLaidOut(sibling)
  );
  let y = 0;
  for (const sibling of siblings) {
    if (sibling === element) break;
    y += heightOf(sibling);
  }
  return { height: heightOf(element), width: 800, x: 0, y };
};

const rowElement = (rowId: string, text = `Row ${rowId}`): HTMLElement => {
  const section = document.createElement("section");
  section.append(
    markedText(text, { ...PAGE, key: `layout.${rowId}.title`, path: "layout.0.title" })
  );
  applyVisualEditingRow(section, OWNER, "layout", rowId);
  return section;
};

const shiftOf = (element: Element | null | undefined): string | null => {
  const token = element?.getAttribute(DATA_VE_FORESEEN_MOVE_ATTR);
  if (!token) return null;
  const rule = document
    .querySelector("style[data-ve-layer]")
    ?.textContent?.split("\n")
    .find((line) => line.startsWith(`[${DATA_VE_FORESEEN_MOVE_ATTR}="${token}"]`));
  return rule?.match(/translate\(([^)]*)\)/u)?.[1] ?? null;
};

const heightGivenTo = (element: Element | null | undefined): string | null => {
  const token = element?.getAttribute(DATA_VE_FORESEEN_GROW_ATTR);
  if (!token) return null;
  const rule = document
    .querySelector("style[data-ve-layer]")
    ?.textContent?.split("\n")
    .find((line) => line.trim().startsWith(`[${DATA_VE_FORESEEN_GROW_ATTR}="${token}"]`));
  return rule?.match(/height: ([^ ;]*)/u)?.[1] ?? null;
};

const nextFrames = () =>
  new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

const ghosts = () => [...document.querySelectorAll<HTMLElement>(`[${DATA_VE_GHOST_ATTR}]`)];

const rowIdsOf = (parent: Element) =>
  [...parent.children].map((child) =>
    child.hasAttribute(DATA_VE_GHOST_ATTR) ? "ghost" : child.getAttribute(DATA_VE_ROW_ATTR)
  );

describe("rows foreseen before the page shows an operation", () => {
  let main: HTMLElement;
  let tracker: FieldTracker;
  let targets: RowTargets;
  let foreseen: ForeseenRows;
  let rows: Record<string, HTMLElement>;

  const track = () => {
    tracker = createFieldTracker(main);
    targets = createRowTargets(main, tracker);
    foreseen = createForeseenRows(targets, stackedLayout);
  };

  beforeEach(() => {
    document.body.innerHTML = "";
    main = document.createElement("main");
    rows = { a: rowElement("a"), b: rowElement("b"), c: rowElement("c") };
    main.append(rows.a as HTMLElement, rows.b as HTMLElement, rows.c as HTMLElement);
    document.body.append(main);
    track();
  });

  afterEach(() => {
    foreseen.dispose();
    targets.dispose();
    tracker.dispose();
    vi.useRealTimers();
  });

  describe("move a row", () => {
    it("by shifting it and its neighbour into each other's place, without moving them in the page", () => {
      foreseen.foresee(LAYOUT, { by: 1, rowId: "a", type: "move" }, { options: OPTIONS });

      expect(shiftOf(rows.a)).toBe("0px, 50px");
      expect(shiftOf(rows.b)).toBe("0px, -100px");
      expect(shiftOf(rows.c)).toBeNull();
      expect(rowIdsOf(main)).toEqual(["a", "b", "c"]);
    });

    it("and lets the shift go once the page shows the rows in the new order", async () => {
      const foresight = foreseen.foresee(
        LAYOUT,
        { by: 1, rowId: "a", type: "move" },
        { options: OPTIONS }
      );
      foresight.settle({ ok: true });
      main.insertBefore(rows.b as HTMLElement, rows.a as HTMLElement);
      await flushMutations();

      expect(shiftOf(rows.a)).toBeNull();
      expect(shiftOf(rows.b)).toBeNull();
    });

    it("keeps the shift while the page still shows the old order after the answer", async () => {
      const foresight = foreseen.foresee(
        LAYOUT,
        { by: 1, rowId: "a", type: "move" },
        { options: OPTIONS }
      );
      foresight.settle({ ok: true });
      await flushMutations();

      expect(shiftOf(rows.a)).toBe("0px, 50px");
    });

    it("takes a second move on top of the first before either is shown", async () => {
      const first = foreseen.foresee(
        LAYOUT,
        { by: 1, rowId: "a", type: "move" },
        { options: OPTIONS }
      );
      const second = foreseen.foresee(LAYOUT, { by: 1, rowId: "a", type: "move" });

      expect(shiftOf(rows.a)).toBe("0px, 250px");
      expect(shiftOf(rows.b)).toBe("0px, -100px");
      expect(shiftOf(rows.c)).toBe("0px, -100px");

      first.settle({ ok: true });
      second.settle({ ok: true });
      main.insertBefore(rows.b as HTMLElement, rows.a as HTMLElement);
      await flushMutations();

      expect(shiftOf(rows.a)).toBe("0px, 200px");
      expect(shiftOf(rows.c)).toBe("0px, -100px");

      main.append(rows.a as HTMLElement);
      await flushMutations();

      expect(shiftOf(rows.a)).toBeNull();
      expect(shiftOf(rows.c)).toBeNull();
    });

    it("rolls the shift back when the operation is refused", () => {
      const foresight = foreseen.foresee(
        LAYOUT,
        { by: 1, rowId: "a", type: "move" },
        { options: OPTIONS }
      );
      foresight.settle({ ok: false, refusal: "changed" });

      expect(shiftOf(rows.a)).toBeNull();
      expect(shiftOf(rows.b)).toBeNull();
    });

    it("draws nothing for an answer that comes once it is disposed of", () => {
      vi.useFakeTimers();
      const foresight = foreseen.foresee(
        LAYOUT,
        { by: 1, rowId: "a", type: "move" },
        { options: OPTIONS }
      );

      foreseen.dispose();
      foresight.settle({ ok: true });

      expect(vi.getTimerCount()).toBe(0);
    });

    it("gives up on the shift when the page never shows the answer", () => {
      vi.useFakeTimers();
      const foresight = foreseen.foresee(
        LAYOUT,
        { by: 1, rowId: "a", type: "move" },
        { options: OPTIONS }
      );
      foresight.settle({ ok: true });
      vi.advanceTimersByTime(FORESEEN_KEPT_MS);

      expect(shiftOf(rows.a)).toBeNull();
    });
  });

  describe("hide or show a row", () => {
    it("dims a row that is hidden until the page shows it hidden", async () => {
      const foresight = foreseen.foresee(
        LAYOUT,
        { hidden: true, rowId: "b", type: "setVisibility" },
        { options: OPTIONS }
      );

      expect(rows.b?.getAttribute(DATA_VE_FORESEEN_ATTR)).toBe(FORESEEN_HIDDEN);

      foresight.settle({ ok: true });
      applyVisualEditingRow(rows.b as HTMLElement, OWNER, "layout", "b", { hidden: true });
      await flushMutations();

      expect(rows.b?.hasAttribute(DATA_VE_FORESEEN_ATTR)).toBe(false);
    });

    it("lights up the placeholder of a hidden row that is shown again", () => {
      applyVisualEditingRow(rows.b as HTMLElement, OWNER, "layout", "b", { hidden: true });
      foreseen.foresee(
        LAYOUT,
        { hidden: false, rowId: "b", type: "setVisibility" },
        { options: { ...OPTIONS, hiddenRowIds: ["b"] } }
      );

      expect(rows.b?.getAttribute(DATA_VE_FORESEEN_ATTR)).toBe(FORESEEN_SHOWN);
    });
  });

  describe("remove a row", () => {
    it("collapses it at once and forgets it once the page no longer shows it", async () => {
      const foresight = foreseen.foresee(
        LAYOUT,
        { rowId: "b", type: "remove" },
        { options: OPTIONS }
      );

      expect(rows.b?.getAttribute(DATA_VE_FORESEEN_ATTR)).toBe(FORESEEN_GONE);
      expect(shiftOf(rows.c)).toBeNull();

      foresight.settle({ ok: true, restoreToken: "t1" });
      rows.b?.remove();
      await flushMutations();

      expect(foreseen.isForeseeing(LAYOUT)).toBe(false);
    });

    it("brings back a copy of the row in its place when the removal is undone", async () => {
      const removal = foreseen.foresee(
        LAYOUT,
        { rowId: "b", type: "remove" },
        { options: OPTIONS }
      );
      removal.settle({ ok: true, restoreToken: "t1" });
      rows.b?.remove();
      await flushMutations();

      const restoring = foreseen.foresee(
        LAYOUT,
        { token: "t1", type: "restore" },
        { options: { ...OPTIONS, rowIds: ["a", "c"] } }
      );

      expect(rowIdsOf(main)).toEqual(["a", "ghost", "c"]);
      expect(ghosts()[0]?.textContent).toBe("Row b");

      restoring.settle({ newRowId: "b", ok: true });
      main.insertBefore(rowElement("b"), rows.c as HTMLElement);
      await flushMutations();

      expect(ghosts()).toHaveLength(0);
    });
  });

  describe("duplicate a row", () => {
    it("shows a copy without markers right after it, clear of the rows of the page", () => {
      foreseen.foresee(LAYOUT, { rowId: "a", type: "duplicate" }, { options: OPTIONS });

      const [ghost] = ghosts();
      expect(rowIdsOf(main)).toEqual(["a", "ghost", "b", "c"]);
      expect(ghost?.textContent).toBe("Row a");
      expect(ghost?.querySelector("[data-ve-row]")).toBeNull();
      expect(ghost?.getAttribute("aria-hidden")).toBe("true");
      expect(targets.rowsOf(rowsFieldAddressOf(LAYOUT))).toHaveLength(3);
    });

    it("drops the copy once the page shows the new row", async () => {
      const foresight = foreseen.foresee(
        LAYOUT,
        { rowId: "a", type: "duplicate" },
        { options: OPTIONS }
      );
      foresight.settle({ newRowId: "a2", ok: true });
      rows.a?.after(rowElement("a2", "Row a"));
      await flushMutations();

      expect(ghosts()).toHaveLength(0);
      expect(foreseen.isForeseeing(LAYOUT)).toBe(false);
    });

    it("drops the copy when the duplication fails", () => {
      const foresight = foreseen.foresee(
        LAYOUT,
        { rowId: "a", type: "duplicate" },
        { options: OPTIONS }
      );
      foresight.settle({ ok: false, refusal: "limit" });

      expect(ghosts()).toHaveLength(0);
    });
  });

  describe("add a row", () => {
    it("shows a placeholder with the label of the block where the row goes", () => {
      foreseen.foresee(
        LAYOUT,
        { beside: "b", blockType: "cards", side: "before", type: "add" },
        { label: "Cards", options: OPTIONS }
      );

      expect(rowIdsOf(main)).toEqual(["a", "ghost", "b", "c"]);
      expect(ghosts()[0]?.textContent).toBe("Cards");
    });

    it("lets the site fill the placeholder and takes the fill back with the placeholder", async () => {
      const renderer = { fill: vi.fn(), prefetch: vi.fn(), release: vi.fn() };
      foreseen.dispose();
      foreseen = createForeseenRows(targets, stackedLayout, renderer);
      const foresight = foreseen.foresee(
        LAYOUT,
        { beside: "b", blockType: "cards", side: "before", templateId: "t1", type: "add" },
        { label: "Cards", options: OPTIONS }
      );
      const [ghost] = ghosts();

      expect(renderer.fill).toHaveBeenCalledWith(ghost, {
        ...LAYOUT,
        blockType: "cards",
        templateId: "t1",
      });
      foresight.settle({ newRowId: "n", ok: true });
      rows.b?.before(rowElement("n"));
      await flushMutations();

      expect(ghosts()).toHaveLength(0);
      expect(renderer.release).toHaveBeenCalledWith(ghost);
    });

    it("keeps the placeholder past the time it gives other operations, until the page shows the new row", async () => {
      vi.useFakeTimers();
      const foresight = foreseen.foresee(
        LAYOUT,
        { beside: "b", blockType: "cards", side: "before", type: "add" },
        { label: "Cards", options: OPTIONS }
      );
      foresight.settle({ newRowId: "n", ok: true });
      main.append(rows.c as HTMLElement);
      await vi.advanceTimersByTimeAsync(FORESEEN_KEPT_MS * 3);

      expect(rowIdsOf(main)).toEqual(["a", "ghost", "b", "c"]);

      rows.b?.before(rowElement("n"));
      await vi.advanceTimersByTimeAsync(0);

      expect(ghosts()).toHaveLength(0);
      expect(foreseen.isForeseeing(LAYOUT)).toBe(false);
    });

    it("takes the placeholder away once told the page will not show the new row", () => {
      const foresight = foreseen.foresee(
        LAYOUT,
        { beside: "b", blockType: "cards", side: "before", type: "add" },
        { label: "Cards", options: OPTIONS }
      );
      foresight.settle({ newRowId: "n", ok: true });

      foreseen.release(LAYOUT, "n");

      expect(ghosts()).toHaveLength(0);
      expect(foreseen.isForeseeing(LAYOUT)).toBe(false);
    });

    it("hands the placeholder over to the new row by growing that row from the height of the placeholder, then lets the row be", async () => {
      const foresight = foreseen.foresee(
        LAYOUT,
        { beside: "b", blockType: "cards", side: "before", type: "add" },
        { label: "Cards", options: OPTIONS }
      );
      foresight.settle({ newRowId: "n", ok: true });
      const added = rowElement("n");
      rows.b?.before(added);
      await flushMutations();

      expect(ghosts()).toHaveLength(0);
      expect(heightGivenTo(added)).toBe(`${GHOST_HEIGHT}px`);

      await nextFrames();

      expect(heightGivenTo(added)).toBe(`${HEIGHTS.n}px`);

      await waitFor(FORESEEN_MOVE_MS);

      expect(added.hasAttribute(DATA_VE_FORESEEN_GROW_ATTR)).toBe(false);
    });

    it("grows only within the motion the reader allows", async () => {
      const foresight = foreseen.foresee(
        LAYOUT,
        { beside: "b", blockType: "cards", side: "before", type: "add" },
        { label: "Cards", options: OPTIONS }
      );
      foresight.settle({ newRowId: "n", ok: true });
      rows.b?.before(rowElement("n"));
      await flushMutations();

      const styleText = document.querySelector("style[data-ve-layer]")?.textContent ?? "";
      const allowedMotionAt = styleText.indexOf("@media (prefers-reduced-motion: no-preference)");
      expect(allowedMotionAt).toBeGreaterThan(-1);
      expect(styleText.indexOf(`[${DATA_VE_FORESEEN_GROW_ATTR}="`)).toBeGreaterThan(
        allowedMotionAt
      );
    });
  });

  it("forgets everything it drew when disposed", () => {
    foreseen.foresee(LAYOUT, { rowId: "a", type: "duplicate" }, { options: OPTIONS });
    foreseen.foresee(LAYOUT, { rowId: "c", type: "remove" });
    foreseen.dispose();

    expect(ghosts()).toHaveLength(0);
    expect(document.querySelector(`[${DATA_VE_FORESEEN_ATTR}]`)).toBeNull();
    expect(document.querySelector("style[data-ve-layer]")).toBeNull();
    foreseen = createForeseenRows(targets, stackedLayout);
  });
});

describe("a copy foreseen beside rows that React renders", () => {
  type Section = { id: string; title: string };

  const Sections = ({ sections }: { sections: readonly Section[] }) => (
    <main>
      {sections.map(({ id, title }) => (
        <section key={id} {...visualEditingRow(OWNER, "layout", id)}>
          {title}
        </section>
      ))}
    </main>
  );

  it("lets React move, add and remove its rows around the copy, then leaves no trace", async () => {
    const container = document.createElement("div");
    document.body.replaceChildren(container);
    const root = createRoot(container);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const initial = [
      { id: "a", title: "A" },
      { id: "b", title: "B" },
      { id: "c", title: "C" },
    ];
    act(() => root.render(<Sections sections={initial} />));
    const main = container.querySelector("main") as HTMLElement;
    const tracker = createFieldTracker(main);
    const targets = createRowTargets(main, tracker);
    const foreseen = createForeseenRows(targets, stackedLayout);

    const foresight = foreseen.foresee(
      LAYOUT,
      { rowId: "a", type: "duplicate" },
      { options: OPTIONS }
    );
    expect(rowIdsOf(main)).toEqual(["a", "ghost", "b", "c"]);

    act(() =>
      root.render(
        <Sections
          sections={[
            { id: "c", title: "C" },
            { id: "a", title: "A" },
            { id: "d", title: "D" },
          ]}
        />
      )
    );
    expect(rowIdsOf(main).filter((rowId) => rowId !== "ghost")).toEqual(["c", "a", "d"]);

    foresight.settle({ newRowId: "a2", ok: true });
    act(() =>
      root.render(
        <Sections
          sections={[
            { id: "a", title: "A" },
            { id: "a2", title: "A" },
            { id: "b", title: "B" },
            { id: "c", title: "C" },
          ]}
        />
      )
    );
    await flushMutations();

    expect(rowIdsOf(main)).toEqual(["a", "a2", "b", "c"]);
    expect(errors).not.toHaveBeenCalled();

    foreseen.dispose();
    targets.dispose();
    tracker.dispose();
    act(() => root.unmount());
    errors.mockRestore();
  });
});
