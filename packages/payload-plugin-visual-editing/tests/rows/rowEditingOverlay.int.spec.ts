import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Overlay, OverlayCtx } from "../../src/client/createOverlay";
import type { VeRowOperationMessage, VeRowOptions } from "../../src/shared/protocol";

import { createOverlay } from "../../src/client/createOverlay";
import { ROW_ANSWER_TIME_LIMIT_MS } from "../../src/client/inlineEditing/adminEditChannel";
import { DATA_VE_SAVE_STATUS_ATTR } from "../../src/client/inlineEditing/saveStatus";
import { DATA_VE_EDITING_ATTR } from "../../src/client/inlineEditing/textEditing";
import {
  ONE_OPERATION_HELD_MS,
  ROW_CLEAR_GRACE_MS,
  TOOLBAR_AIM_STALL_MS,
  ROWS_SHOWN_WITHIN_MS,
} from "../../src/client/rows/rowEditing";
import {
  DATA_VE_ROW_ACTION_ATTR,
  DATA_VE_ROW_FRAME_ATTR,
  ROW_ACTIONS,
  ROWS_LAYER,
} from "../../src/client/rows/rowToolbar";
import { applyVisualEditingRow } from "../../src/client/visualEditingRow";
import {
  VE_OPEN_FORMS_TYPE,
  VE_ROW_OPERATION_ANSWER_TYPE,
  VE_ROW_OPERATION_TYPE,
  VE_ROW_OPTIONS_ANSWER_TYPE,
  VE_ROW_OPTIONS_REQUEST_TYPE,
} from "../../src/shared/protocol";

import { markedText } from "../support/markedData";
import { click, overlayCtx } from "../support/overlay";
import { postFromAdmin, restorePreviewWindow, stubAdminWindow } from "../support/previewWindow";

const PAGE = { collectionSlug: "pages", docId: "7", kind: "collection" } as const;

const HEADER = { collectionSlug: "header", kind: "global" } as const;

const LAYOUT = { ...PAGE, locale: "en", path: "layout" };

const OPTIONS: VeRowOptions = {
  canUpdate: true,
  isSortable: true,
  kind: "blocks",
  maxRows: null,
  minRows: 0,
  readOnly: false,
  rowIds: ["hero", "grid", "cta"],
};

const ITEMS = "layout.1.items";

const OPTIONS_OF_ITEMS: VeRowOptions = { ...OPTIONS, kind: "array", rowIds: ["one", "two"] };

type OptionsByPath = Record<string, VeRowOptions | null>;

const textOfRow = (visible: string, path: string, key: string) =>
  markedText(visible, { ...PAGE, key, path });

const element = (tag: string, ...children: (Node | string)[]): HTMLElement => {
  const created = document.createElement(tag);
  created.append(...children);
  return created;
};

const drawn = (created: HTMLElement, top: number, height = 200): HTMLElement => {
  created.getBoundingClientRect = () => new DOMRect(0, top, 800, height);
  return created;
};

const layer = () => document.querySelector(`[data-ve-layer="${ROWS_LAYER}"]`);

const shadowOfTheLayer = () => layer()?.shadowRoot as ShadowRoot;

const toolbar = () =>
  shadowOfTheLayer().querySelector<HTMLElement>('[role="toolbar"]') as HTMLElement;

const frame = () =>
  shadowOfTheLayer().querySelector<HTMLElement>(`[${DATA_VE_ROW_FRAME_ATTR}]`) as HTMLElement;

const button = (action: string) =>
  shadowOfTheLayer().querySelector<HTMLButtonElement>(
    `[${DATA_VE_ROW_ACTION_ATTR}="${action}"]`
  ) as HTMLButtonElement;

const isToolbarShown = () => layer() !== null && toolbar().style.display !== "none";

const pointAt = (target: Element, at?: { x: number; y: number }) => {
  const { height, left, top, width } = target.getBoundingClientRect();
  const { x, y } = at ?? { x: left + width / 2, y: top + height / 2 };
  target.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: x, clientY: y }));
};

const status = () => document.querySelector(`[${DATA_VE_SAVE_STATUS_ATTR}]`)?.shadowRoot;

const statusLabel = () => status()?.querySelector("span")?.textContent;

const statusButton = () => status()?.querySelector("button") as HTMLButtonElement;

const settle = () => vi.advanceTimersByTimeAsync(0);

const moveOnto = (target: Element) =>
  target.dispatchEvent(new MouseEvent("pointermove", { bubbles: true }));

describe("row operations on the page", () => {
  let main: HTMLElement;
  let hero: HTMLElement;
  let grid: HTMLElement;
  let firstItem: HTMLElement;
  let cta: HTMLElement;
  let overlay: Overlay;
  let ctx: OverlayCtx;
  let postToAdmin: ReturnType<typeof vi.fn>;

  const start = (overrides: Partial<OverlayCtx> = {}) => {
    ctx = overlayCtx({
      inlineEditing: true,
      instantPreview: true,
      locale: "en",
      mode: "hover",
      ...overrides,
    });
    overlay = createOverlay(main, () => ctx);
  };

  const tellForms = (told: object = {}) =>
    postFromAdmin({
      open: [],
      supports: ["rows"],
      takesEdits: { ...PAGE, locale: "en" },
      type: VE_OPEN_FORMS_TYPE,
      ...told,
    });

  const posted = <Message extends { type: string }>(type: string) =>
    postToAdmin.mock.calls
      .map(([message]) => message as Message & { requestId: string })
      .filter((message) => message.type === type);

  const answeredRequests = new Set<string>();

  const answerOptions = async (
    options: VeRowOptions | null = OPTIONS,
    ofItems = OPTIONS_OF_ITEMS
  ) => {
    const byPath: OptionsByPath = { [ITEMS]: ofItems, layout: options };
    for (const asked of posted<{ type: string; path: string }>(VE_ROW_OPTIONS_REQUEST_TYPE)) {
      if (answeredRequests.has(asked.requestId)) continue;
      answeredRequests.add(asked.requestId);
      postFromAdmin({
        options: byPath[asked.path] ?? null,
        requestId: asked.requestId,
        type: VE_ROW_OPTIONS_ANSWER_TYPE,
      });
    }
    await settle();
  };

  const press = async (action: string) => {
    button(action).click();
    await settle();
  };

  const answerOperation = async (answer: object = { ok: true }) => {
    const asked = posted(VE_ROW_OPERATION_TYPE).at(-1);
    postFromAdmin({ ...answer, requestId: asked?.requestId, type: VE_ROW_OPERATION_ANSWER_TYPE });
    await settle();
  };

  const pointAtRowOfAnOpenForm = async (
    target: Element,
    options?: VeRowOptions | null,
    ofItems?: VeRowOptions
  ) => {
    tellForms();
    pointAt(target);
    await settle();
    await answerOptions(options, ofItems);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("innerHeight", 800);
    document.body.innerHTML = "";
    main = element("main");
    document.body.append(main);
    hero = drawn(
      element("section", element("h2", textOfRow("Hello", "layout.0.title", "layout.hero.title"))),
      0
    );
    firstItem = drawn(
      element("li", textOfRow("One", "layout.1.items.0.label", "layout.grid.items.one.label")),
      260,
      40
    );
    grid = drawn(
      element(
        "section",
        element("h2", textOfRow("Grid", "layout.1.title", "layout.grid.title")),
        element(
          "ul",
          firstItem,
          element("li", textOfRow("Two", "layout.1.items.1.label", "layout.grid.items.two.label"))
        )
      ),
      200
    );
    cta = drawn(
      element("section", element("p", textOfRow("Buy", "layout.2.label", "layout.cta.label"))),
      400
    );
    main.append(hero, grid, cta);
    answeredRequests.clear();
    postToAdmin = vi.fn();
    stubAdminWindow({ closed: false, postMessage: postToAdmin });
  });

  afterEach(() => {
    overlay.dispose();
    restorePreviewWindow();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  describe("are offered", () => {
    it("for a row of the document whose form is open next to an admin that supports rows, once the form told its rows", async () => {
      start();
      tellForms();

      pointAt(hero);
      await settle();

      expect(isToolbarShown()).toBe(false);
      expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE)).toMatchObject([{ ...LAYOUT, rowId: "hero" }]);

      await answerOptions();

      expect(isToolbarShown()).toBe(true);
      expect(frame().style.display).toBe("block");
    });

    it("with every button of what the row can do", async () => {
      start();

      await pointAtRowOfAnOpenForm(grid);

      expect(button(ROW_ACTIONS.up).disabled).toBe(false);
      expect(button(ROW_ACTIONS.down).disabled).toBe(false);
      expect(button(ROW_ACTIONS.duplicate).disabled).toBe(false);
      expect(button(ROW_ACTIONS.remove).disabled).toBe(false);
    });

    it("without Move up for the first row and without Move down for the last", async () => {
      start();
      await pointAtRowOfAnOpenForm(hero);
      expect(button(ROW_ACTIONS.up).disabled).toBe(true);
      expect(button(ROW_ACTIONS.down).disabled).toBe(false);

      pointAt(cta);
      await settle();
      await answerOptions();

      expect(button(ROW_ACTIONS.up).disabled).toBe(false);
      expect(button(ROW_ACTIONS.down).disabled).toBe(true);
    });

    it("without Duplicate at the most rows and without Delete at the fewest", async () => {
      start();

      await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, maxRows: 3, minRows: 3 });

      expect(button(ROW_ACTIONS.duplicate).disabled).toBe(true);
      expect(button(ROW_ACTIONS.remove).disabled).toBe(true);
      expect(button(ROW_ACTIONS.up).disabled).toBe(false);
    });

    it("for the innermost row under the pointer, asking the rows of every field around it", async () => {
      start();
      tellForms();

      pointAt(firstItem);
      await settle();

      expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE)).toMatchObject([
        { path: ITEMS, rowId: "one" },
        { path: "layout", rowId: "grid" },
      ]);

      await answerOptions();
      await press(ROW_ACTIONS.down);

      expect(posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE).at(-1)).toMatchObject({
        operation: { by: 1, rowId: "one", type: "move" },
        path: ITEMS,
      });
    });

    it("with a button that selects the parent row, kept while the pointer stays in the same inner row", async () => {
      start();
      await pointAtRowOfAnOpenForm(firstItem);
      expect(button(ROW_ACTIONS.parent).hidden).toBe(false);

      await press(ROW_ACTIONS.parent);
      expect(button(ROW_ACTIONS.parent).hidden).toBe(true);

      pointAt(firstItem);
      await settle();
      await press(ROW_ACTIONS.down);

      expect(posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE).at(-1)).toMatchObject({
        operation: { by: 1, rowId: "grid", type: "move" },
        path: "layout",
      });
    });

    it("with the parent row alone for an inner row that can do nothing itself", async () => {
      start();

      await pointAtRowOfAnOpenForm(firstItem, OPTIONS, { ...OPTIONS_OF_ITEMS, canUpdate: false });

      expect(isToolbarShown()).toBe(true);
      expect(button(ROW_ACTIONS.parent).hidden).toBe(false);
      expect(button(ROW_ACTIONS.up).disabled).toBe(true);
      expect(button(ROW_ACTIONS.remove).disabled).toBe(true);
    });

    it("without a parent button when no row around the inner one can do anything", async () => {
      start();

      await pointAtRowOfAnOpenForm(firstItem, { ...OPTIONS, readOnly: true });

      expect(isToolbarShown()).toBe(true);
      expect(button(ROW_ACTIONS.parent).hidden).toBe(true);
    });

    it("for a row the page marked that holds no text", async () => {
      const picture = drawn(element("section", element("img")), 600);
      applyVisualEditingRow(picture, { collection: "pages", id: "7" }, "layout", "picture");
      main.append(picture);
      start();

      await pointAtRowOfAnOpenForm(picture, { ...OPTIONS, rowIds: [...OPTIONS.rowIds, "picture"] });

      expect(isToolbarShown()).toBe(true);
      expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE)).toMatchObject([{ ...LAYOUT, rowId: "picture" }]);
    });
  });

  describe("are not offered", () => {
    it("for a row that can do nothing and has no parent row that can", async () => {
      start();

      await pointAtRowOfAnOpenForm(hero, { ...OPTIONS, maxRows: 1, minRows: 1, rowIds: ["hero"] });

      expect(isToolbarShown()).toBe(false);
      expect(frame().style.display).toBe("none");
    });

    it("for an editor who may not update the field, for a read-only field and for a row the form does not hold", async () => {
      start();

      await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, canUpdate: false });
      expect(isToolbarShown()).toBe(false);

      pointAt(hero);
      await settle();
      await answerOptions({ ...OPTIONS, readOnly: true });
      expect(isToolbarShown()).toBe(false);

      pointAt(cta);
      await settle();
      await answerOptions({ ...OPTIONS, rowIds: ["hero", "grid"] });
      expect(isToolbarShown()).toBe(false);
    });

    it("next to an admin that does not say it supports rows", async () => {
      start();
      tellForms({ supports: undefined });

      pointAt(hero);
      await settle();

      expect(isToolbarShown()).toBe(false);
      expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE)).toEqual([]);
    });

    it("before an admin told its forms", async () => {
      start();

      pointAt(hero);
      await settle();

      expect(isToolbarShown()).toBe(false);
    });

    it("for a document whose form is not the open one", async () => {
      start();
      tellForms({ takesEdits: { ...HEADER, locale: "en" } });

      pointAt(hero);
      await settle();

      expect(isToolbarShown()).toBe(false);
    });

    it("for a document a drawer of the admin holds", async () => {
      start();
      tellForms({ open: [PAGE], takesEdits: { ...HEADER, locale: "en" } });

      pointAt(hero);
      await settle();

      expect(isToolbarShown()).toBe(false);
    });

    it("in a tab of its own, without an admin window", async () => {
      restorePreviewWindow();
      start();

      pointAt(hero);
      await settle();

      expect(isToolbarShown()).toBe(false);
    });

    it("when the page turns row operations off", async () => {
      start({ rowOperations: false });
      tellForms();

      pointAt(hero);
      await settle();

      expect(layer()).toBeNull();
    });

    it("without editing on the page", async () => {
      start({ inlineEditing: false });
      tellForms();

      pointAt(hero);
      await settle();

      expect(layer()).toBeNull();
    });

    it("while the toggle is off, and again once it is back on", async () => {
      start();
      await pointAtRowOfAnOpenForm(hero);
      expect(isToolbarShown()).toBe(true);

      ctx = { ...ctx, inlineEditing: false, mode: "off" };
      overlay.applyMode();
      expect(layer()).toBeNull();

      ctx = { ...ctx, inlineEditing: true, mode: "hover" };
      overlay.applyMode();
      pointAt(hero);
      await settle();
      await answerOptions();
      expect(isToolbarShown()).toBe(true);
    });

    it("while a text of the page is edited, also with the focus in the toolbar of that edit", async () => {
      const outside = element("input");
      document.body.append(outside);
      start();
      await pointAtRowOfAnOpenForm(hero);
      const edited = hero.querySelector("h2") as HTMLElement;

      edited.setAttribute(DATA_VE_EDITING_ATTR, "");
      pointAt(hero);
      await settle();
      expect(isToolbarShown()).toBe(false);

      outside.focus();
      pointAt(grid);
      await settle();
      expect(isToolbarShown()).toBe(false);

      edited.removeAttribute(DATA_VE_EDITING_ATTR);
      pointAt(grid);
      await settle();
      expect(isToolbarShown()).toBe(true);
    });

    it("once the pointer left the rows for a while", async () => {
      const aside = element("aside", "Elsewhere");
      document.body.append(aside);
      start();
      await pointAtRowOfAnOpenForm(hero);

      pointAt(aside, { x: 780, y: 700 });
      await vi.advanceTimersByTimeAsync(ROW_CLEAR_GRACE_MS - 1);
      expect(isToolbarShown()).toBe(true);

      await vi.advanceTimersByTimeAsync(1);
      expect(isToolbarShown()).toBe(false);
    });
  });

  describe("while the pointer is on its way from the row to the toolbar", () => {
    const placeOfTheToolbar = () => {
      const [, left, top] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/u.exec(
        toolbar().style.transform
      ) as unknown as [string, string, string];
      return { left: Number(left), top: Number(top) };
    };

    const FROM = { x: 300, y: 210 };

    const onTheWay = (share: number) => {
      const { left, top } = placeOfTheToolbar();
      return { x: FROM.x + (left - FROM.x) * share, y: FROM.y + (top - FROM.y) * share };
    };

    const enterTheRowAt = async (at: { x: number; y: number }) => {
      await pointAtRowOfAnOpenForm(grid);
      pointAt(grid, at);
      await settle();
    };

    it("stay on their row though the pointer crosses another row, and mark that row for the styles of the site", async () => {
      start();
      await enterTheRowAt(FROM);

      pointAt(hero, onTheWay(0.5));
      await vi.advanceTimersByTimeAsync(TOOLBAR_AIM_STALL_MS - 1);
      pointAt(hero, onTheWay(0.8));
      await vi.advanceTimersByTimeAsync(TOOLBAR_AIM_STALL_MS - 1);
      pointAt(layer() as Element);
      await vi.advanceTimersByTimeAsync(TOOLBAR_AIM_STALL_MS * 2);

      expect(grid.hasAttribute("data-ve-row-active")).toBe(true);
      expect(hero.hasAttribute("data-ve-row-active")).toBe(false);
      await press(ROW_ACTIONS.up);
      expect(posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE).at(-1)).toMatchObject({
        operation: { rowId: "grid" },
      });
    });

    const clickOnTheToolbarByThePointer = () => {
      const pressed = new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 });
      (layer() as Element).dispatchEvent(pressed);
      return pressed;
    };

    it("take a click on the toolbar the pointer came to from its row, over the badge of a field as well", async () => {
      start();
      await enterTheRowAt(FROM);
      const badge = element("div");
      badge.setAttribute("data-ve-layer", "badge");
      document.body.append(badge);

      moveOnto(badge);
      moveOnto(layer() as Element);

      expect(clickOnTheToolbarByThePointer().defaultPrevented).toBe(false);
      badge.remove();
    });

    it("leave a click on the toolbar the pointer jumped onto after a press elsewhere, as on Undo, and take the row under the pointer", async () => {
      start();
      await enterTheRowAt(FROM);
      const chip = element("div");
      chip.setAttribute("data-ve-layer", "status");
      document.body.append(chip);
      Object.defineProperty(document, "elementsFromPoint", {
        configurable: true,
        value: () => [layer(), hero],
      });

      chip.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
      moveOnto(layer() as Element);
      const pressed = clickOnTheToolbarByThePointer();
      await settle();
      await answerOptions();

      Reflect.deleteProperty(document, "elementsFromPoint");
      chip.remove();
      expect(pressed.defaultPrevented).toBe(true);
      expect(posted(VE_ROW_OPERATION_TYPE)).toEqual([]);
      expect(hero.hasAttribute("data-ve-row-active")).toBe(true);
    });

    it("leave a click on the toolbar after a press on Undo, though the pointer had come to that toolbar from its row before and the row is still the same", async () => {
      start();
      await enterTheRowAt(FROM);
      moveOnto(layer() as Element);
      expect(clickOnTheToolbarByThePointer().defaultPrevented).toBe(false);
      const chip = element("div");
      chip.setAttribute("data-ve-layer", "status");
      document.body.append(chip);

      moveOnto(chip);
      chip.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
      moveOnto(layer() as Element);

      expect(clickOnTheToolbarByThePointer().defaultPrevented).toBe(true);
      chip.remove();
    });

    it("stay on their row while the pointer rests right at the toolbar, off the straight way to it", async () => {
      start();
      await enterTheRowAt(FROM);
      const { left, top } = placeOfTheToolbar();

      pointAt(hero, { x: left - 8, y: top + 4 });
      await vi.advanceTimersByTimeAsync(TOOLBAR_AIM_STALL_MS * 3);

      expect(grid.hasAttribute("data-ve-row-active")).toBe(true);
    });

    it("move to the row the pointer rests on beside the toolbar, though it rests close to the toolbar", async () => {
      start();
      await enterTheRowAt(FROM);
      const { left, top } = placeOfTheToolbar();

      pointAt(hero, { x: left - 13, y: top + 4 });
      await vi.advanceTimersByTimeAsync(TOOLBAR_AIM_STALL_MS);
      await answerOptions();

      expect(hero.hasAttribute("data-ve-row-active")).toBe(true);
      expect(grid.hasAttribute("data-ve-row-active")).toBe(false);
    });

    it("stay on their row while the pointer rests right at the toolbar outside the element of the page", async () => {
      const outside = element("div");
      document.body.append(outside);
      start();
      await enterTheRowAt(FROM);
      const { left, top } = placeOfTheToolbar();

      pointAt(outside, { x: left, y: top - 8 });
      await vi.advanceTimersByTimeAsync(TOOLBAR_AIM_STALL_MS * 3);

      expect(grid.hasAttribute("data-ve-row-active")).toBe(true);
      expect(isToolbarShown()).toBe(true);
      outside.remove();
    });

    it("stay on their row for a slow hand that pauses a third of a second on each step across another row", async () => {
      start();
      await enterTheRowAt(FROM);

      for (const share of [0.2, 0.4, 0.6, 0.8]) {
        pointAt(hero, onTheWay(share));
        await vi.advanceTimersByTimeAsync(300);
      }
      moveOnto(layer() as Element);

      expect(grid.hasAttribute("data-ve-row-active")).toBe(true);
      expect(clickOnTheToolbarByThePointer().defaultPrevented).toBe(false);
    });

    it("mark one row at most, though an element of the page still carries the mark from before", async () => {
      hero.setAttribute("data-ve-row-active", "");
      start();
      await enterTheRowAt(FROM);

      expect([...document.querySelectorAll("[data-ve-row-active]")]).toEqual([grid]);
    });

    it("mark only the row under the pointer after visual editing was turned off and on again", async () => {
      start();
      await enterTheRowAt(FROM);
      ctx = { ...ctx, inlineEditing: false, mode: "off" };
      overlay.applyMode();
      ctx = { ...ctx, inlineEditing: true, mode: "hover" };
      overlay.applyMode();

      pointAt(cta);
      await settle();
      await answerOptions();

      expect([...document.querySelectorAll("[data-ve-row-active]")]).toEqual([cta]);
    });

    it("take the mark of the active row off when visual editing is turned off", async () => {
      start();
      await enterTheRowAt(FROM);
      expect(grid.hasAttribute("data-ve-row-active")).toBe(true);

      ctx = { ...ctx, inlineEditing: false, mode: "off" };
      overlay.applyMode();

      expect(document.querySelector("[data-ve-row-active]")).toBeNull();
    });

    it("move to the other row when the pointer stops on it for a while", async () => {
      start();
      await enterTheRowAt(FROM);

      pointAt(hero, onTheWay(0.5));
      await vi.advanceTimersByTimeAsync(TOOLBAR_AIM_STALL_MS);
      await answerOptions();

      expect(hero.hasAttribute("data-ve-row-active")).toBe(true);
      expect(grid.hasAttribute("data-ve-row-active")).toBe(false);
    });

    it("move to the other row at once when the pointer goes another way than to the toolbar", async () => {
      start();
      await enterTheRowAt(FROM);

      pointAt(hero, { x: 780, y: 20 });
      await settle();

      expect(hero.hasAttribute("data-ve-row-active")).toBe(true);
    });

    it("move to the other row when the pointer turns back from the toolbar", async () => {
      start();
      await enterTheRowAt(FROM);

      pointAt(hero, onTheWay(0.7));
      await settle();
      expect(grid.hasAttribute("data-ve-row-active")).toBe(true);

      pointAt(hero, onTheWay(0.2));
      await settle();
      expect(hero.hasAttribute("data-ve-row-active")).toBe(true);
    });
  });

  it("stay while the pointer is on the toolbar itself", async () => {
    const aside = element("aside", "Elsewhere");
    document.body.append(aside);
    start();
    await pointAtRowOfAnOpenForm(hero);

    pointAt(aside);
    pointAt(layer() as Element);
    await vi.advanceTimersByTimeAsync(ROW_CLEAR_GRACE_MS * 2);

    expect(isToolbarShown()).toBe(true);
  });

  describe("are run", () => {
    it("by a message that names the document, the field, the row by its id and the locale", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);

      await press(ROW_ACTIONS.up);

      expect(posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE)).toEqual([
        {
          ...LAYOUT,
          operation: { by: -1, rowId: "grid", type: "move" },
          requestId: expect.any(String),
          type: VE_ROW_OPERATION_TYPE,
        },
      ]);
      expect(postToAdmin).toHaveBeenLastCalledWith(expect.anything(), ctx.adminOrigin);
    });

    it("once for a second press of Duplicate while the first is on its way, with the toolbar marked busy until the rows are told again", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);

      await press(ROW_ACTIONS.duplicate);
      await press(ROW_ACTIONS.duplicate);

      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(1);
      expect(toolbar().getAttribute("aria-busy")).toBe("true");

      await answerOperation({ newRowId: "copy", ok: true });
      await press(ROW_ACTIONS.duplicate);
      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(1);

      await answerOptions({ ...OPTIONS, rowIds: ["hero", "grid", "copy", "cta"] });
      await press(ROW_ACTIONS.duplicate);
      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(1);
      expect(toolbar().getAttribute("aria-busy")).toBe("true");

      await vi.advanceTimersByTimeAsync(ROWS_SHOWN_WITHIN_MS);
      expect(toolbar().hasAttribute("aria-busy")).toBe(false);

      await press(ROW_ACTIONS.duplicate);
      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(2);
    });

    it("once for a double click when the form answers at once: the second click waits for the page to show the rows, and a moment at the least", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);

      await press(ROW_ACTIONS.duplicate);
      await answerOperation({ newRowId: "copy", ok: true });
      await answerOptions({ ...OPTIONS, rowIds: ["hero", "grid", "copy", "cta"] });
      await vi.advanceTimersByTimeAsync(100);
      await press(ROW_ACTIONS.duplicate);
      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(1);

      grid.after(
        drawn(
          element(
            "section",
            element("h2", textOfRow("Grid", "layout.2.title", "layout.copy.title"))
          ),
          300
        )
      );
      await settle();
      await answerOptions({ ...OPTIONS, rowIds: ["hero", "grid", "copy", "cta"] });
      await press(ROW_ACTIONS.duplicate);
      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(1);

      await vi.advanceTimersByTimeAsync(ONE_OPERATION_HELD_MS);
      await press(ROW_ACTIONS.duplicate);
      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(2);
    });

    it("on for the rows inside a row the page just moved, though the page still shows them at the old place of their row", async () => {
      start();
      await pointAtRowOfAnOpenForm(firstItem);
      await press(ROW_ACTIONS.parent);
      await press(ROW_ACTIONS.up);
      await answerOperation();

      await answerOptions(
        { ...OPTIONS, rowIds: ["grid", "hero", "cta"] },
        { ...OPTIONS_OF_ITEMS, rowIds: ["of-another-row"] }
      );

      expect(statusLabel()).toBe("Moved");
    });

    it("taking the word that the rows were changed elsewhere back once the page shows them as their owner holds them", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, rowIds: ["hero", "grid"] });
      expect(statusLabel()).toBe("Changed elsewhere, reload the page");

      pointAt(hero);
      await settle();
      await answerOptions();

      expect(statusLabel()).toBeUndefined();
      expect(isToolbarShown()).toBe(true);
    });

    it("not at all for a row the page shows that the form no longer holds, saying that the rows were changed elsewhere", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, rowIds: ["hero", "grid"] });

      expect(isToolbarShown()).toBe(false);
      expect(statusLabel()).toBe("Changed elsewhere, reload the page");
    });

    it("not at all once the rows of a field that the page showed in the stored order are swapped elsewhere", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);
      expect(isToolbarShown()).toBe(true);

      pointAt(hero);
      await settle();
      await answerOptions({ ...OPTIONS, rowIds: ["grid", "hero", "cta"] });

      expect(isToolbarShown()).toBe(false);
      expect(statusLabel()).toBe("Changed elsewhere, reload the page");
    });

    it("without the arrows, and with everything else, for a field the site shows in an order of its own from the start", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, rowIds: ["cta", "grid", "hero"] });

      expect(isToolbarShown()).toBe(true);
      expect(statusLabel()).toBeUndefined();
      expect(button(ROW_ACTIONS.up).disabled).toBe(true);
      expect(button(ROW_ACTIONS.down).disabled).toBe(true);
      expect(button(ROW_ACTIONS.remove).disabled).toBe(false);

      await press(ROW_ACTIONS.duplicate);
      expect(posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE).at(-1)?.operation).toEqual({
        rowId: "grid",
        type: "duplicate",
      });
    });

    it("on, after the page rendered what its own move did: the field still shows the stored order", async () => {
      start();
      await pointAtRowOfAnOpenForm(hero);
      await press(ROW_ACTIONS.down);
      await answerOperation();
      await answerOptions({ ...OPTIONS, rowIds: ["grid", "hero", "cta"] });

      grid.after(hero);
      await settle();
      pointAt(hero);
      await settle();
      await answerOptions({ ...OPTIONS, rowIds: ["grid", "hero", "cta"] });

      expect(isToolbarShown()).toBe(true);
      expect(button(ROW_ACTIONS.down).disabled).toBe(false);
      await press(ROW_ACTIONS.down);
      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(2);
    });

    it("for rows the form holds that the page does not show, as a new row the site renders nothing of", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, rowIds: ["hero", "new", "grid", "cta"] });

      expect(isToolbarShown()).toBe(true);
      await press(ROW_ACTIONS.up);
      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(1);
    });

    it("again after an operation of the page itself, though the page has not rendered what it did yet", async () => {
      start();
      await pointAtRowOfAnOpenForm(hero);
      await press(ROW_ACTIONS.down);
      await answerOperation();
      await answerOptions({ ...OPTIONS, rowIds: ["grid", "hero", "cta"] });

      expect(isToolbarShown()).toBe(true);
      expect(statusLabel()).toBe("Moved");
      await press(ROW_ACTIONS.down);
      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(2);
    });

    it("for the row under the pointer when the page renders its rows again and the pointer has not moved, not for the row the toolbar was on", async () => {
      start();
      await pointAtRowOfAnOpenForm(hero);
      const under = vi.fn(() => [grid]);
      Object.defineProperty(document, "elementsFromPoint", { configurable: true, value: under });

      hero.before(cta);
      await settle();
      await answerOptions({ ...OPTIONS, rowIds: ["cta", "hero", "grid"] });
      await press(ROW_ACTIONS.remove);
      await press(ROW_ACTIONS.confirmRemoval);

      Reflect.deleteProperty(document, "elementsFromPoint");
      expect(posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE).at(-1)?.operation).toEqual({
        rowId: "grid",
        type: "remove",
      });
    });

    it("one after the other, each click counted, the next only once the one before was answered", async () => {
      start();
      await pointAtRowOfAnOpenForm(hero);

      await press(ROW_ACTIONS.down);
      await press(ROW_ACTIONS.down);

      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(1);

      await answerOperation();
      expect(posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE)).toMatchObject([
        { operation: { by: 1, rowId: "hero", type: "move" } },
        { operation: { by: 1, rowId: "hero", type: "move" } },
      ]);

      await answerOperation();
      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(2);
    });

    it("with the buttons following the order the clicks will leave, before the page renders it", async () => {
      start();
      await pointAtRowOfAnOpenForm(hero);
      expect(button(ROW_ACTIONS.up).disabled).toBe(true);

      await press(ROW_ACTIONS.down);
      expect(button(ROW_ACTIONS.up).disabled).toBe(false);
      expect(button(ROW_ACTIONS.down).disabled).toBe(false);

      await press(ROW_ACTIONS.down);
      expect(button(ROW_ACTIONS.down).disabled).toBe(true);

      await press(ROW_ACTIONS.down);
      await answerOperation();
      await answerOperation();

      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(2);
    });

    it("with one Undo that takes back every move of the quick clicks", async () => {
      start();
      await pointAtRowOfAnOpenForm(hero);
      await press(ROW_ACTIONS.down);
      await press(ROW_ACTIONS.down);
      await answerOperation();
      await answerOperation();
      const postedBefore = posted(VE_ROW_OPERATION_TYPE).length;

      statusButton().click();
      await settle();
      await answerOperation();
      await answerOperation();

      expect(
        posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE)
          .slice(postedBefore)
          .map(({ operation }) => operation)
      ).toEqual([
        { by: -1, rowId: "hero", type: "move" },
        { by: -1, rowId: "hero", type: "move" },
      ]);
      expect(statusLabel()).toBe("Undone");
    });

    it("with a status beside the toolbar of a row taller than the window, not over it", async () => {
      grid.getBoundingClientRect = () => new DOMRect(0, 200, 800, 2000);
      start();
      toolbar().getBoundingClientRect = () => new DOMRect(0, 0, 120, 28);
      await pointAtRowOfAnOpenForm(grid);
      expect(toolbar().style.transform).toBe("translate(0px, 171px)");

      await press(ROW_ACTIONS.down);
      await answerOperation();
      const chip = document.querySelector(`[${DATA_VE_SAVE_STATUS_ATTR}]`) as HTMLElement;
      chip.getBoundingClientRect = () => new DOMRect(0, 0, 150, 32);
      pointAt(grid);
      await vi.advanceTimersByTimeAsync(50);

      expect([chip.style.left, chip.style.top]).toEqual(["128px", "171px"]);
    });

    it("asking the form for the rows again only once every waiting operation was answered", async () => {
      start();
      await pointAtRowOfAnOpenForm(hero);
      const askedBefore = posted(VE_ROW_OPTIONS_REQUEST_TYPE).length;

      await press(ROW_ACTIONS.down);
      await press(ROW_ACTIONS.down);
      await answerOperation();
      expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE)).toHaveLength(askedBefore);

      await answerOperation();
      expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE)).toHaveLength(askedBefore + 1);

      await answerOptions({ ...OPTIONS, rowIds: ["grid", "hero", "cta"] });
      expect(button(ROW_ACTIONS.down).disabled).toBe(false);
    });

    it("with a status that says what was done and asks the rows of the field again", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);
      const askedBefore = posted(VE_ROW_OPTIONS_REQUEST_TYPE).length;

      await press(ROW_ACTIONS.down);
      await answerOperation();

      expect(statusLabel()).toBe("Moved");
      expect(statusButton().textContent).toBe("Undo");
      expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE).length).toBeGreaterThan(askedBefore);

      await answerOptions({ ...OPTIONS, rowIds: ["hero", "cta", "grid"] });
      expect(button(ROW_ACTIONS.down).disabled).toBe(true);
    });

    it("and taken back by Undo with the move the other way", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);
      await press(ROW_ACTIONS.down);
      await answerOperation();

      statusButton().click();

      expect(posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE).at(-1)).toMatchObject({
        ...LAYOUT,
        operation: { by: -1, rowId: "grid", type: "move" },
      });

      await answerOperation();
      expect(statusLabel()).toBe("Undone");
      expect(statusButton().hidden).toBe(true);
    });

    it("taking the Undo of the operation before off the status the moment the next one is pressed", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);
      await press(ROW_ACTIONS.down);
      await answerOperation();
      expect(statusButton().hidden).toBe(false);
      const sent = posted(VE_ROW_OPERATION_TYPE).length;

      button(ROW_ACTIONS.duplicate).click();
      expect(statusButton().hidden).toBe(true);
      statusButton().click();
      await settle();

      await answerOptions();
      const after = posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE).slice(sent);
      expect(after.map(({ operation }) => operation.type)).toEqual(["duplicate"]);
    });

    it("as a removal only after the editor confirmed it, undone by the token the form answered", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);

      await press(ROW_ACTIONS.remove);
      expect(posted(VE_ROW_OPERATION_TYPE)).toEqual([]);

      await press(ROW_ACTIONS.confirmRemoval);
      expect(posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE).at(-1)?.operation).toEqual({
        rowId: "grid",
        type: "remove",
      });

      await answerOperation({ ok: true, restoreToken: "t-1" });
      expect(statusLabel()).toBe("Removed");

      statusButton().click();
      expect(posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE).at(-1)?.operation).toEqual({
        token: "t-1",
        type: "restore",
      });
    });

    it("without the arrows for a field whose rows cannot be sorted", async () => {
      start();

      await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, isSortable: false });

      expect(button(ROW_ACTIONS.up).disabled).toBe(true);
      expect(button(ROW_ACTIONS.down).disabled).toBe(true);
      expect(button(ROW_ACTIONS.duplicate).disabled).toBe(false);
    });

    it("as a duplication that follows the copy once the page rendered it", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);
      await press(ROW_ACTIONS.duplicate);
      await answerOperation({ newRowId: "copy", ok: true });
      expect(statusLabel()).toBe("Duplicated");

      const copy = drawn(
        element("section", element("h2", textOfRow("Grid", "layout.2.title", "layout.copy.title"))),
        400
      );
      copy.scrollIntoView = vi.fn();
      grid.after(copy);
      await settle();
      await settle();

      expect(copy.scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
      expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE).at(-1)).toMatchObject({ rowId: "copy" });
    });

    it("as a move that follows the row to its new place once the page rendered it there", async () => {
      grid.scrollIntoView = vi.fn();
      start();
      await pointAtRowOfAnOpenForm(grid);
      await press(ROW_ACTIONS.down);
      await answerOperation();
      expect(grid.scrollIntoView).not.toHaveBeenCalled();

      cta.after(grid);
      await settle();
      await settle();

      expect(grid.scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
      expect(isToolbarShown()).toBe(true);
    });

    it("scrolling to the row once, not each time the page renders after that", async () => {
      grid.scrollIntoView = vi.fn();
      start();
      await pointAtRowOfAnOpenForm(grid);
      await press(ROW_ACTIONS.down);
      await answerOperation();

      hero.append(element("p", "Rendered before the move shows"));
      await settle();
      await settle();
      expect(grid.scrollIntoView).not.toHaveBeenCalled();

      cta.after(grid);
      await settle();
      await settle();
      main.append(element("section", "Rendered later"));
      hero.after(grid);
      await settle();
      await settle();

      expect(grid.scrollIntoView).toHaveBeenCalledOnce();
    });

    it("no longer following the row once the editor points at another one", async () => {
      grid.scrollIntoView = vi.fn();
      start();
      await pointAtRowOfAnOpenForm(grid);
      await press(ROW_ACTIONS.down);
      await answerOperation();

      pointAt(hero);
      cta.after(grid);
      await settle();
      await settle();

      expect(grid.scrollIntoView).not.toHaveBeenCalled();
    });

    it("with a status that asks to reload when the row was changed elsewhere", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);

      await press(ROW_ACTIONS.up);
      await answerOperation({ ok: false, refusal: "changed" });

      expect(statusLabel()).toBe("Changed elsewhere, reload the page");
      expect(statusButton().textContent).toBe("Reload");
    });

    it("and said to have failed when the admin does not answer in time", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);

      await press(ROW_ACTIONS.up);
      await vi.advanceTimersByTimeAsync(ROW_ANSWER_TIME_LIMIT_MS + 1000);

      expect(statusLabel()).toBe("Not done");
    });
  });

  describe("from the keyboard", () => {
    it("are shown for the row that holds the focus", async () => {
      const link = element("a", "More");
      link.setAttribute("href", "#more");
      cta.querySelector("p")?.append(link);
      start();
      tellForms();

      link.focus();
      await settle();
      await answerOptions();

      expect(isToolbarShown()).toBe(true);
      expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE).at(-1)).toMatchObject({ rowId: "cta" });
    });

    it("take the focus on Alt+F10 and hand it back to the page on Escape", async () => {
      const link = element("a", "More");
      link.setAttribute("href", "#more");
      cta.querySelector("p")?.append(link);
      start();
      tellForms();
      link.focus();
      await settle();
      await answerOptions();

      const shortcut = new KeyboardEvent("keydown", {
        altKey: true,
        bubbles: true,
        cancelable: true,
        key: "F10",
      });
      link.dispatchEvent(shortcut);

      expect(shortcut.defaultPrevented).toBe(true);
      expect(shadowOfTheLayer().activeElement).toBe(button(ROW_ACTIONS.up));

      button(ROW_ACTIONS.up).dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Escape" })
      );

      expect(document.activeElement).toBe(link);
      expect(isToolbarShown()).toBe(true);
    });

    it("leave Alt+F10 to the page while no row is shown", () => {
      start();

      const shortcut = new KeyboardEvent("keydown", {
        altKey: true,
        bubbles: true,
        cancelable: true,
        key: "F10",
      });
      document.body.dispatchEvent(shortcut);

      expect(shortcut.defaultPrevented).toBe(false);
    });
  });

  it("leave a click on a text of the row to the edit of that text", async () => {
    start();
    await pointAtRowOfAnOpenForm(hero);

    click(hero.querySelector("h2") as Element);

    expect(posted(VE_ROW_OPERATION_TYPE)).toEqual([]);
  });

  it("take the layer off the page with the overlay", async () => {
    start();
    await pointAtRowOfAnOpenForm(hero);

    overlay.dispose();

    expect(layer()).toBeNull();
    start();
  });
});
