import { type Mock, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type Overlay, type OverlayCtx, createOverlay } from "../../src/client/createOverlay";
import {
  type VeBlockTemplateOption,
  type VeRowOperationMessage,
  type VeRowOptions,
  DATA_VE_ROW_ACTIVE_ATTR,
  VE_BLOCK_TEMPLATES_PATH,
  VE_DOCUMENT_NOT_SAVED_TYPE,
  VE_DOCUMENT_SAVED_TYPE,
  VE_ENDPOINT_ANSWER_TYPE,
  VE_ENDPOINT_REQUEST_TYPE,
  VE_MESSAGE_TYPE,
  VE_OPEN_FORMS_TYPE,
  VE_ROW_OPERATION_ANSWER_TYPE,
  VE_ROW_OPERATION_TYPE,
  VE_ROW_OPTIONS_ANSWER_TYPE,
  VE_ROW_OPTIONS_REQUEST_TYPE,
  VE_ROW_PREPARE_TYPE,
} from "../../src/shared/protocol";

import { ROW_ANSWER_TIME_LIMIT_MS } from "../../src/client/inlineEditing/adminEditChannel";
import { DATA_VE_SAVE_STATUS_ATTR } from "../../src/client/inlineEditing/saveStatus";
import { DATA_VE_EDITING_ATTR } from "../../src/client/inlineEditing/textEditing";
import {
  OWN_STATUS_KEPT_MS,
  REPEATED_PRESS_MS,
  ROW_CLEAR_GRACE_MS,
  TOOLBAR_AIM_STALL_MS,
  ROWS_SHOWN_WITHIN_MS,
  ROW_FOLLOWED_MS,
  TEMPLATES_KEPT_MS,
  TEMPLATES_WAIT_MS,
} from "../../src/client/rows/rowEditing";
import {
  DATA_VE_ROW_ACTION_ATTR,
  DATA_VE_ROW_FRAME_ATTR,
  DATA_VE_ROW_HIDDEN_FRAME_ATTR,
  ROW_ACTIONS,
  ROWS_LAYER,
} from "../../src/client/rows/rowToolbar";
import { DATA_VE_BLOCK_PICKER_ATTR } from "../../src/client/rows/blockPicker";
import { FORESEEN_MOVE_MS } from "../../src/client/rows/foreseenRows";
import {
  DATA_VE_FORESEEN_ATTR,
  DATA_VE_GHOST_ATTR,
  FORESEEN_GONE,
  FORESEEN_HIDDEN,
} from "../../src/client/rows/foreseenRows";
import { applyVisualEditingRow, applyVisualEditingRows } from "../../src/client/visualEditingRow";

import { markedText } from "../support/markedData";
import { click, overlayCtx } from "../support/overlay";
import { postFromAdmin, restorePreviewWindow, stubAdminWindow } from "../support/previewWindow";

const PAGE = { collectionSlug: "pages", docId: "7", kind: "collection" } as const;

const HEADER = { collectionSlug: "header", kind: "global" } as const;

const LAYOUT = { ...PAGE, locale: "en", path: "layout" };

const HERO_BLOCK = { label: "Hero", slug: "hero" };

const CARDS_BLOCK = {
  imageURL: "https://cms.example.com/cards.png",
  label: "Cards",
  slug: "cards",
};

const OPTIONS: VeRowOptions = {
  addsRows: true,
  blocks: [HERO_BLOCK, CARDS_BLOCK],
  canUpdate: true,
  hidableRowIds: [],
  hiddenRowIds: [],
  isSortable: true,
  kind: "blocks",
  maxRows: null,
  minRows: 0,
  readOnly: false,
  rowIds: ["hero", "grid", "cta"],
};

const ITEMS = "layout.1.items";

const OPTIONS_OF_ITEMS: VeRowOptions = {
  ...OPTIONS,
  blocks: [],
  kind: "array",
  rowIds: ["one", "two"],
};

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
  let postToAdmin: Mock;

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
      supports: ["rows", "templates"],
      takesEdits: { ...PAGE, locale: "en" },
      type: VE_OPEN_FORMS_TYPE,
      ...told,
    });

  const posted = <Message extends { type: string }>(type: string) =>
    postToAdmin.mock.calls
      .map(([message]) => message as Message & { requestId: string })
      .filter((message) => message.type === type);

  const answeredRequests = new Set<string>();
  let templates: VeBlockTemplateOption[] = [];
  let areTemplatesAnswered = true;

  const answerTemplates = async () => {
    const asked = posted<{ type: string; path: string; body: unknown }>(VE_ENDPOINT_REQUEST_TYPE);
    for (const { path, requestId } of asked) {
      if (answeredRequests.has(requestId) || path !== VE_BLOCK_TEMPLATES_PATH) continue;
      answeredRequests.add(requestId);
      postFromAdmin({
        answer: { templates },
        ok: areTemplatesAnswered,
        requestId,
        type: VE_ENDPOINT_ANSWER_TYPE,
      });
    }
    await settle();
  };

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
    await answerTemplates();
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
    templates = [];
    areTemplatesAnswered = true;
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

    it("asking the rows of a field inside a row by the ids of the rows around it, not by an index that may be of another row by now", async () => {
      start();
      tellForms();

      pointAt(firstItem);
      await settle();

      expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE)).toMatchObject([
        { key: "layout.grid.items", path: ITEMS, rowId: "one" },
        { key: "layout", path: "layout", rowId: "grid" },
      ]);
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

    it("take a press on the toolbar that came under the pointer resting on its row", async () => {
      start();
      await enterTheRowAt(FROM);

      (layer() as Element).dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));

      expect(clickOnTheToolbarByThePointer().defaultPrevented).toBe(false);
    });

    it("keep a row moved from the toolbar under the pointer, so the next press lands on the same toolbar", async () => {
      start();
      await enterTheRowAt(FROM);
      moveOnto(layer() as Element);
      const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => undefined);

      await press(ROW_ACTIONS.up);
      drawn(grid, 0);
      await vi.advanceTimersByTimeAsync(FORESEEN_MOVE_MS);

      expect(scrollBy).toHaveBeenCalledWith({ behavior: "instant", top: -200 });
      scrollBy.mockRestore();
    });

    it("keep that row under the pointer after the page renders its rows again, until the pointer moves", async () => {
      start();
      await enterTheRowAt(FROM);
      moveOnto(layer() as Element);
      const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => undefined);

      await press(ROW_ACTIONS.up);
      await vi.advanceTimersByTimeAsync(FORESEEN_MOVE_MS);
      drawn(grid, 120);
      main.append(element("p", "rendered again"));
      await settle();
      expect(scrollBy).toHaveBeenLastCalledWith({ behavior: "instant", top: -80 });

      pointAt(grid, { x: FROM.x + 40, y: FROM.y });
      drawn(grid, 60);
      main.append(element("p", "rendered once more"));
      await settle();
      expect(scrollBy).toHaveBeenCalledTimes(1);
      scrollBy.mockRestore();
    });

    it("leave the scroll of the page alone after a move pressed by keyboard", async () => {
      start();
      await enterTheRowAt(FROM);
      const scrollBy = vi.spyOn(window, "scrollBy").mockImplementation(() => undefined);

      await press(ROW_ACTIONS.up);
      drawn(grid, 0);
      await vi.advanceTimersByTimeAsync(FORESEEN_MOVE_MS);

      expect(scrollBy).not.toHaveBeenCalled();
      scrollBy.mockRestore();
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

  describe("run through the form, whose autosave then fails", () => {
    const WITH_VISIBILITY: VeRowOptions = { ...OPTIONS, hidableRowIds: ["hero", "grid"] };

    const tellTheSave = async (type: string, document: object = PAGE) => {
      postFromAdmin({ ...document, locale: "en", type });
      await settle();
    };

    const statusTone = () => status()?.querySelector('[role="status"]')?.getAttribute("data-tone");

    it("say Not saved instead of Moved, and leave the toolbar free for the next operation", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);
      await press(ROW_ACTIONS.up);
      await answerOperation();
      expect(statusLabel()).toBe("Moved");

      await tellTheSave(VE_DOCUMENT_NOT_SAVED_TYPE);
      await answerOptions({ ...OPTIONS, rowIds: ["grid", "hero", "cta"] });

      expect(statusLabel()).toBe("Not saved");
      expect(statusTone()).toBe("error");
      expect(toolbar().hasAttribute("aria-busy")).toBe(false);
      await press(ROW_ACTIONS.down);
      expect(posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE).at(-1)?.operation).toEqual({
        by: 1,
        rowId: "grid",
        type: "move",
      });
    });

    it("show the rows again as their document stores them", async () => {
      start();
      await pointAtRowOfAnOpenForm(hero, WITH_VISIBILITY);
      await press(ROW_ACTIONS.visibility);
      await answerOperation();
      expect(hero.getAttribute(DATA_VE_FORESEEN_ATTR)).toBe(FORESEEN_HIDDEN);

      await tellTheSave(VE_DOCUMENT_NOT_SAVED_TYPE);

      expect(hero.hasAttribute(DATA_VE_FORESEEN_ATTR)).toBe(false);
      expect(statusLabel()).toBe("Not saved");
    });

    it("keep what they showed when the autosave of another document fails", async () => {
      start();
      await pointAtRowOfAnOpenForm(hero, WITH_VISIBILITY);
      await press(ROW_ACTIONS.visibility);
      await answerOperation();

      await tellTheSave(VE_DOCUMENT_NOT_SAVED_TYPE, HEADER);

      expect(hero.getAttribute(DATA_VE_FORESEEN_ATTR)).toBe(FORESEEN_HIDDEN);
      expect(statusLabel()).toBe("Hidden");
    });

    it("keep saying Moved when the autosave succeeds", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);
      await press(ROW_ACTIONS.up);
      await answerOperation();

      await tellTheSave(VE_DOCUMENT_SAVED_TYPE);

      expect(statusLabel()).toBe("Moved");
    });
  });

  describe("are run", () => {
    it("by a message that names the document, the field, the row by its id and the locale", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);

      await press(ROW_ACTIONS.up);

      expect(posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE)).toEqual([
        {
          ...LAYOUT,
          key: "layout",
          operation: { by: -1, rowId: "grid", type: "move" },
          requestId: expect.any(String),
          type: VE_ROW_OPERATION_TYPE,
        },
      ]);
      expect(postToAdmin).toHaveBeenLastCalledWith(expect.anything(), ctx.adminOrigin);
    });

    it("once for a double click on Duplicate, with the toolbar busy until the admin answers, not until the page shows the rows", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);

      await press(ROW_ACTIONS.duplicate);
      await press(ROW_ACTIONS.duplicate);

      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(1);
      expect(toolbar().getAttribute("aria-busy")).toBe("true");

      await answerOperation({ newRowId: "copy", ok: true });

      expect(toolbar().hasAttribute("aria-busy")).toBe(false);
    });

    it("in turn for presses that come while an earlier one is on its way, each sent once the one before is answered", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);

      await press(ROW_ACTIONS.duplicate);
      await vi.advanceTimersByTimeAsync(REPEATED_PRESS_MS);
      await press(ROW_ACTIONS.duplicate);

      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(1);
      await answerOperation({ newRowId: "copy", ok: true });
      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(2);
      expect(toolbar().getAttribute("aria-busy")).toBe("true");

      await answerOperation({ newRowId: "second-copy", ok: true });

      expect(toolbar().hasAttribute("aria-busy")).toBe(false);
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

    it("on for the rows inside a row the page moved a while ago, never told as changed elsewhere", async () => {
      start();
      await pointAtRowOfAnOpenForm(firstItem);
      await press(ROW_ACTIONS.parent);
      await press(ROW_ACTIONS.up);
      await answerOperation();
      const afterTheMove = async () =>
        answerOptions(
          { ...OPTIONS, rowIds: ["grid", "hero", "cta"] },
          { ...OPTIONS_OF_ITEMS, rowIds: ["of-another-row"] }
        );
      await afterTheMove();
      await vi.advanceTimersByTimeAsync(OWN_STATUS_KEPT_MS);

      pointAt(hero);
      await settle();
      pointAt(firstItem);
      await settle();
      await afterTheMove();

      expect(statusLabel()).not.toBe("Changed elsewhere, reload the page");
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
      await settle();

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
      await settle();
      expect(posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE).at(-1)?.operation).toEqual({
        token: "t-1",
        type: "restore",
      });
    });

    it("shown at once, before the form answers, and taken back when the form refuses", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);

      await press(ROW_ACTIONS.remove);
      await press(ROW_ACTIONS.confirmRemoval);
      expect(grid.getAttribute(DATA_VE_FORESEEN_ATTR)).toBe(FORESEEN_GONE);

      await answerOperation({ ok: false, refusal: "changed" });
      expect(grid.hasAttribute(DATA_VE_FORESEEN_ATTR)).toBe(false);
    });

    it("as a copy shown right after its row at once, while the form is still duplicating it", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);

      await press(ROW_ACTIONS.duplicate);

      const copy = grid.nextElementSibling;
      expect(copy?.hasAttribute(DATA_VE_GHOST_ATTR)).toBe(true);
      expect(copy?.textContent).toBe("GridOneTwo");
    });

    it("bringing a removed row back at once when its removal is undone", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);
      await press(ROW_ACTIONS.remove);
      await press(ROW_ACTIONS.confirmRemoval);
      await answerOperation({ ok: true, restoreToken: "t-1" });
      grid.remove();
      await settle();

      statusButton().click();
      await settle();

      const restored = hero.nextElementSibling;
      expect(restored?.hasAttribute(DATA_VE_GHOST_ATTR)).toBe(true);
      expect(restored?.textContent).toBe("GridOneTwo");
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

  describe("add a row", () => {
    const pickerCards = () => [
      ...(document
        .querySelector(`[${DATA_VE_BLOCK_PICKER_ATTR}]`)
        ?.shadowRoot?.querySelectorAll<HTMLButtonElement>(".grid button") ?? []),
    ];

    const lastOperation = () => posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE).at(-1);

    it("to an array at once, above or below the row, without a picker", async () => {
      start();
      await pointAtRowOfAnOpenForm(firstItem);

      await press(ROW_ACTIONS.addAfter);
      expect(document.querySelector(`[${DATA_VE_BLOCK_PICKER_ATTR}]`)).toBeNull();
      expect(lastOperation()).toMatchObject({
        operation: { beside: "one", side: "after", type: "add" },
        path: ITEMS,
      });

      await answerOperation({ newRowId: "three", ok: true });
      await answerOptions(OPTIONS, { ...OPTIONS_OF_ITEMS, rowIds: ["one", "three", "two"] });
      await vi.advanceTimersByTimeAsync(ROWS_SHOWN_WITHIN_MS);
      await press(ROW_ACTIONS.addBefore);

      expect(lastOperation()?.operation).toEqual({ beside: "one", side: "before", type: "add" });
    });

    it("to a blocks field after the editor picked one of the blocks the form offers", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);

      await press(ROW_ACTIONS.addAfter);

      expect(posted(VE_ROW_OPERATION_TYPE)).toEqual([]);
      expect(pickerCards().map((card) => card.querySelector("span")?.textContent)).toEqual([
        "Hero",
        "Cards",
      ]);
      expect(pickerCards()[1]?.querySelector("img")?.getAttribute("src")).toBe(
        "https://cms.example.com/cards.png"
      );

      pickerCards()[1]?.click();
      await settle();

      expect(lastOperation()).toMatchObject({
        ...LAYOUT,
        operation: { beside: "grid", blockType: "cards", side: "after", type: "add" },
      });
    });

    it("asking the admin to prepare a block while the editor points at its card or at the + of an array", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);
      await press(ROW_ACTIONS.addAfter);

      pickerCards()[1]?.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
      expect(posted(VE_ROW_PREPARE_TYPE)).toEqual([
        expect.objectContaining({ ...LAYOUT, blockType: "cards" }),
      ]);
      expect(posted(VE_ROW_OPERATION_TYPE)).toEqual([]);

      pickerCards()[1]?.click();
      await settle();
      await answerOperation({ newRowId: "new", ok: true });
      await pointAtRowOfAnOpenForm(firstItem);
      button(ROW_ACTIONS.addAfter).dispatchEvent(new MouseEvent("pointerenter"));

      expect(posted(VE_ROW_PREPARE_TYPE).at(-1)).toEqual(
        expect.objectContaining({ path: ITEMS, type: VE_ROW_PREPARE_TYPE })
      );
      expect(posted(VE_ROW_PREPARE_TYPE).at(-1)).not.toHaveProperty("blockType");
    });

    it("asking the site to render a block in the locale of the page while the editor points at its card, and showing it where the row goes", async () => {
      const rowRenderer = { fill: vi.fn(), prefetch: vi.fn(), release: vi.fn() };
      start({ rowRenderer });
      await pointAtRowOfAnOpenForm(grid);
      await press(ROW_ACTIONS.addAfter);

      pickerCards()[1]?.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
      expect(rowRenderer.prefetch).toHaveBeenCalledWith(
        expect.objectContaining({ ...LAYOUT, blockType: "cards", locale: "en" })
      );

      pickerCards()[1]?.click();
      await settle();

      expect(rowRenderer.fill).toHaveBeenCalledWith(
        expect.any(HTMLElement),
        expect.objectContaining({ ...LAYOUT, blockType: "cards", locale: "en" })
      );
    });

    it("handing the focus back to the + when the picker closes without a pick, and to the toolbar of the new row once the page shows it", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);
      button(ROW_ACTIONS.addBefore).focus();
      await press(ROW_ACTIONS.addBefore);

      document.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Escape" })
      );
      expect(shadowOfTheLayer().activeElement).toBe(button(ROW_ACTIONS.addBefore));

      await press(ROW_ACTIONS.addBefore);
      pickerCards()[0]?.click();
      await settle();
      expect(shadowOfTheLayer().activeElement).toBe(button(ROW_ACTIONS.addBefore));

      await answerOperation({ newRowId: "added", ok: true });
      const added = drawn(
        element("section", element("h2", textOfRow("New", "layout.1.title", "layout.added.title"))),
        200
      );
      added.scrollIntoView = vi.fn();
      grid.before(added);
      await settle();
      await settle();
      await answerOptions({ ...OPTIONS, rowIds: ["hero", "added", "grid", "cta"] });

      expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE).at(-1)).toMatchObject({ rowId: "added" });
      expect(shadowOfTheLayer().activeElement).toBe(button(ROW_ACTIONS.up));
    });

    it("with its buttons on the side edges for rows the page lays out beside each other, and on the top and the bottom edge for rows below each other", async () => {
      const second = grid.querySelectorAll("li")[1] as HTMLElement;
      firstItem.getBoundingClientRect = () => new DOMRect(0, 260, 380, 120);
      second.getBoundingClientRect = () => new DOMRect(400, 260, 380, 120);
      start();
      const plus = (action: string) => button(action).style.transform;
      for (const action of [ROW_ACTIONS.addBefore, ROW_ACTIONS.addAfter]) {
        button(action).getBoundingClientRect = () => new DOMRect(0, 0, 22, 22);
      }

      await pointAtRowOfAnOpenForm(firstItem);
      expect(plus(ROW_ACTIONS.addBefore)).toBe("translate(0px, 309px)");
      expect(plus(ROW_ACTIONS.addAfter)).toBe("translate(369px, 309px)");

      pointAt(grid.querySelector("h2") as Element);
      await settle();
      expect(plus(ROW_ACTIONS.addBefore)).toBe("translate(389px, 189px)");
      expect(plus(ROW_ACTIONS.addAfter)).toBe("translate(389px, 389px)");
    });

    it("adding nothing when the editor closes the picker", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);
      await press(ROW_ACTIONS.addBefore);

      document.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Escape" })
      );
      await settle();

      expect(document.querySelector(`[${DATA_VE_BLOCK_PICKER_ATTR}]`)).toBeNull();
      expect(posted(VE_ROW_OPERATION_TYPE)).toEqual([]);
    });

    it("of the only block a field offers at once, without the picker", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, blocks: [HERO_BLOCK] });

      await press(ROW_ACTIONS.addBefore);

      expect(lastOperation()?.operation).toEqual({
        beside: "grid",
        blockType: "hero",
        side: "before",
        type: "add",
      });
    });

    describe("from a template of the project", () => {
      const LAUNCH_HERO: VeBlockTemplateOption = {
        blockType: "hero",
        id: "t-1",
        imageURL: "https://cms.example.com/launch.png",
        label: "Launch hero",
      };

      const TEAM_CARDS: VeBlockTemplateOption = { blockType: "cards", id: "t-2", label: "Team" };

      const SALE_HERO: VeBlockTemplateOption = { blockType: "hero", id: "t-3", label: "Sale hero" };

      const OF_A_BLOCK_NOT_OFFERED: VeBlockTemplateOption = {
        blockType: "banner",
        id: "t-4",
        label: "Banner",
      };

      const pickerShadow = () =>
        document.querySelector(`[${DATA_VE_BLOCK_PICKER_ATTR}]`)?.shadowRoot as ShadowRoot;

      const pickerTabs = () => [
        ...pickerShadow().querySelectorAll<HTMLButtonElement>('[role="tab"]'),
      ];

      const namesOfCards = () =>
        pickerCards().map((card) => card.querySelector("span")?.textContent);

      const templatesAsked = () =>
        posted<{ type: string; path: string; body: unknown }>(VE_ENDPOINT_REQUEST_TYPE).filter(
          ({ path }) => path === VE_BLOCK_TEMPLATES_PATH
        );

      it("asking the admin for the templates of the field as soon as the field takes a row", async () => {
        start();
        await pointAtRowOfAnOpenForm(grid);

        expect(templatesAsked().map(({ body }) => body)).toEqual([{ ...LAYOUT, key: "layout" }]);
      });

      it("asking for none for an array, a full field or a field the editor may not change", async () => {
        start();
        await pointAtRowOfAnOpenForm(firstItem, { ...OPTIONS, maxRows: 3 });

        expect(templatesAsked()).toEqual([]);
      });

      it("offering them on a second tab, each under the name of its block, in the order of the blocks", async () => {
        templates = [TEAM_CARDS, LAUNCH_HERO, SALE_HERO];
        start();
        await pointAtRowOfAnOpenForm(grid);

        await press(ROW_ACTIONS.addAfter);

        expect(pickerTabs().map((tab) => tab.textContent)).toEqual(["Blocks", "Presets"]);
        expect(pickerShadow().querySelector<HTMLElement>('[role="tablist"]')?.hidden).toBe(false);
        expect(namesOfCards()).toEqual(["Hero", "Cards"]);

        pickerTabs()[1]?.click();

        expect(namesOfCards()).toEqual(["Launch hero", "Sale hero", "Team"]);
        expect(
          [...pickerShadow().querySelectorAll(".grid h3")].map((heading) => heading.textContent)
        ).toEqual(["Hero", "Cards"]);
        expect(pickerCards()[0]?.querySelector("img")?.getAttribute("src")).toBe(
          "https://cms.example.com/launch.png"
        );
      });

      it("adding the row of a picked template with its id and its block", async () => {
        templates = [LAUNCH_HERO, TEAM_CARDS];
        start();
        await pointAtRowOfAnOpenForm(grid);
        await press(ROW_ACTIONS.addBefore);
        pickerTabs()[1]?.click();

        pickerCards()[1]?.click();
        await settle();

        expect(lastOperation()).toMatchObject({
          ...LAYOUT,
          operation: {
            beside: "grid",
            blockType: "cards",
            side: "before",
            templateId: "t-2",
            type: "add",
          },
        });
      });

      it("adding a plain block from the first tab with no template", async () => {
        templates = [LAUNCH_HERO];
        start();
        await pointAtRowOfAnOpenForm(grid);
        await press(ROW_ACTIONS.addAfter);

        pickerCards()[0]?.click();
        await settle();

        expect(lastOperation()?.operation).toEqual({
          beside: "grid",
          blockType: "hero",
          side: "after",
          type: "add",
        });
      });

      it("leaving out the templates of a block the form does not offer here", async () => {
        templates = [OF_A_BLOCK_NOT_OFFERED, LAUNCH_HERO];
        start();
        await pointAtRowOfAnOpenForm(grid);
        await press(ROW_ACTIONS.addAfter);
        pickerTabs()[1]?.click();

        expect(namesOfCards()).toEqual(["Launch hero"]);
      });

      it("showing the picker as before, with no tabs, when no template fits the field", async () => {
        templates = [OF_A_BLOCK_NOT_OFFERED];
        start();
        await pointAtRowOfAnOpenForm(grid);

        await press(ROW_ACTIONS.addAfter);

        expect(pickerShadow().querySelector<HTMLElement>('[role="tablist"]')?.hidden).toBe(true);
        expect(namesOfCards()).toEqual(["Hero", "Cards"]);
      });

      it("opening the picker for the only block of a field when it has templates", async () => {
        templates = [LAUNCH_HERO];
        start();
        await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, blocks: [HERO_BLOCK] });

        await press(ROW_ACTIONS.addBefore);

        expect(posted(VE_ROW_OPERATION_TYPE)).toEqual([]);
        expect(pickerTabs().map((tab) => tab.textContent)).toEqual(["Blocks", "Presets"]);
      });

      it("finding blocks and templates in one search", async () => {
        templates = [LAUNCH_HERO, TEAM_CARDS];
        start();
        await pointAtRowOfAnOpenForm(grid);
        await press(ROW_ACTIONS.addAfter);
        const search = pickerShadow().querySelector("input") as HTMLInputElement;

        search.value = "hero";
        search.dispatchEvent(new Event("input", { bubbles: true }));

        expect(namesOfCards()).toEqual(["Hero", "Launch hero"]);
      });

      it("with a status that says Added and an Undo that removes the row", async () => {
        templates = [LAUNCH_HERO];
        start();
        await pointAtRowOfAnOpenForm(grid);
        await press(ROW_ACTIONS.addAfter);
        pickerTabs()[1]?.click();
        pickerCards()[0]?.click();
        await settle();
        await answerOperation({ newRowId: "added", ok: true });

        expect(statusLabel()).toBe("Added");

        statusButton().click();
        await settle();

        expect(lastOperation()?.operation).toEqual({ rowId: "added", type: "remove" });
      });

      it("not opening the row of a template in the form, since it comes filled in", async () => {
        templates = [LAUNCH_HERO];
        start();
        await pointAtRowOfAnOpenForm(grid);
        await press(ROW_ACTIONS.addAfter);
        pickerTabs()[1]?.click();
        pickerCards()[0]?.click();
        await settle();
        await answerOperation({ newRowId: "added", ok: true });

        expect(posted(VE_MESSAGE_TYPE)).toEqual([]);
      });

      it("adding nothing and saying so when the admin refuses the template", async () => {
        templates = [LAUNCH_HERO];
        start();
        await pointAtRowOfAnOpenForm(grid);
        await press(ROW_ACTIONS.addAfter);
        pickerTabs()[1]?.click();
        pickerCards()[0]?.click();
        await settle();

        await answerOperation({ ok: false, refusal: "failed" });

        expect(statusLabel()).toBe("Not done");
        expect(statusButton().hidden).toBe(true);
      });

      it("waiting a moment for templates still on their way, and opening without them when they are late", async () => {
        start();
        tellForms();
        pointAt(grid);
        await settle();
        const asked = posted<{ type: string; path: string }>(VE_ROW_OPTIONS_REQUEST_TYPE).at(-1);
        postFromAdmin({
          options: OPTIONS,
          requestId: asked?.requestId,
          type: VE_ROW_OPTIONS_ANSWER_TYPE,
        });
        await settle();

        await press(ROW_ACTIONS.addAfter);
        expect(document.querySelector(`[${DATA_VE_BLOCK_PICKER_ATTR}]`)).toBeNull();

        await vi.advanceTimersByTimeAsync(TEMPLATES_WAIT_MS);

        expect(namesOfCards()).toEqual(["Hero", "Cards"]);
        expect(pickerShadow().querySelector<HTMLElement>('[role="tablist"]')?.hidden).toBe(true);
      });

      const optionsAlone = async () => {
        tellForms();
        pointAt(grid);
        await settle();
        const asked = posted<{ type: string; path: string }>(VE_ROW_OPTIONS_REQUEST_TYPE).at(-1);
        postFromAdmin({
          options: OPTIONS,
          requestId: asked?.requestId,
          type: VE_ROW_OPTIONS_ANSWER_TYPE,
        });
        await settle();
      };

      it("showing the + as busy while it waits, so a second click neither opens a second picker nor adds twice", async () => {
        templates = [LAUNCH_HERO];
        start();
        await optionsAlone();
        const plus = button(ROW_ACTIONS.addAfter);
        plus.focus();

        await press(ROW_ACTIONS.addAfter);
        expect(plus.getAttribute("aria-busy")).toBe("true");
        expect(plus.getAttribute("aria-disabled")).toBe("true");
        expect(plus.disabled).toBe(false);
        expect(shadowOfTheLayer().activeElement).toBe(plus);

        await press(ROW_ACTIONS.addAfter);
        await press(ROW_ACTIONS.addBefore);
        await answerTemplates();

        expect(plus.hasAttribute("aria-busy")).toBe(false);
        expect(plus.hasAttribute("aria-disabled")).toBe(false);
        expect(document.querySelectorAll(`[${DATA_VE_BLOCK_PICKER_ATTR}]`)).toHaveLength(1);
        expect(pickerTabs().map((tab) => tab.textContent)).toEqual(["Blocks", "Presets"]);
        expect(posted(VE_ROW_OPERATION_TYPE)).toEqual([]);
      });

      it("keeping the focus on the + it was pressed with and the keys pressed meanwhile away from the page", async () => {
        start();
        await optionsAlone();
        const plus = button(ROW_ACTIONS.addAfter);
        const heardByThePage = vi.fn();
        document.addEventListener("keydown", heardByThePage);

        await press(ROW_ACTIONS.addAfter);
        const typed = new KeyboardEvent("keydown", {
          bubbles: true,
          cancelable: true,
          composed: true,
          key: " ",
        });
        plus.dispatchEvent(typed);
        document.removeEventListener("keydown", heardByThePage);

        expect(shadowOfTheLayer().activeElement).toBe(plus);
        expect(typed.defaultPrevented).toBe(true);
        expect(heardByThePage).not.toHaveBeenCalled();
      });

      it("opening at once with the templates it knew after they went stale, and asking for them again meanwhile", async () => {
        templates = [LAUNCH_HERO];
        start();
        await pointAtRowOfAnOpenForm(grid);
        await vi.advanceTimersByTimeAsync(TEMPLATES_KEPT_MS + 1);

        await press(ROW_ACTIONS.addAfter);

        expect(pickerTabs().map((tab) => tab.textContent)).toEqual(["Blocks", "Presets"]);
        expect(templatesAsked()).toHaveLength(2);
        expect(button(ROW_ACTIONS.addAfter).hasAttribute("aria-busy")).toBe(false);
      });

      it("opening no later than the limit after the press, however late the admin answers", async () => {
        start();
        await optionsAlone();

        await press(ROW_ACTIONS.addAfter);
        await vi.advanceTimersByTimeAsync(TEMPLATES_WAIT_MS - 1);
        expect(document.querySelector(`[${DATA_VE_BLOCK_PICKER_ATTR}]`)).toBeNull();

        await vi.advanceTimersByTimeAsync(1);

        expect(namesOfCards()).toEqual(["Hero", "Cards"]);
      });

      describe("when the admin window is replaced while the page stays, as after a reload of the admin", () => {
        const optionsFromTheAdmin = async () => {
          const asked = posted<{ type: string; path: string }>(VE_ROW_OPTIONS_REQUEST_TYPE).at(-1);
          postFromAdmin({
            options: OPTIONS,
            requestId: asked?.requestId,
            type: VE_ROW_OPTIONS_ANSWER_TYPE,
          });
          await settle();
        };

        it("stops waiting for the templates the old window never answered, and asks the new one", async () => {
          templates = [LAUNCH_HERO];
          start();
          tellForms();
          pointAt(grid);
          await settle();
          await optionsFromTheAdmin();
          expect(templatesAsked()).toHaveLength(1);

          const postToTheNewAdmin = vi.fn();
          stubAdminWindow({ closed: false, postMessage: postToTheNewAdmin });
          postToAdmin = postToTheNewAdmin;
          tellForms();
          await vi.advanceTimersByTimeAsync(ROW_ANSWER_TIME_LIMIT_MS + 1000);

          pointAt(hero);
          await settle();
          pointAt(grid);
          await settle();
          await answerOptions();
          await press(ROW_ACTIONS.addAfter);

          expect(templatesAsked()).toHaveLength(1);
          expect(pickerTabs().map((tab) => tab.textContent)).toEqual(["Blocks", "Presets"]);
          expect(button(ROW_ACTIONS.addAfter).hasAttribute("aria-busy")).toBe(false);
        });

        it("opens the picker on every press meanwhile, never leaving the + busy", async () => {
          start();
          tellForms();
          pointAt(grid);
          await settle();
          await optionsFromTheAdmin();
          stubAdminWindow({ closed: false, postMessage: vi.fn() });

          for (const _attempt of [1, 2, 3]) {
            await press(ROW_ACTIONS.addAfter);
            await vi.advanceTimersByTimeAsync(TEMPLATES_WAIT_MS);
            expect(namesOfCards()).toEqual(["Hero", "Cards"]);
            document.dispatchEvent(
              new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Escape" })
            );
            expect(button(ROW_ACTIONS.addAfter).hasAttribute("aria-busy")).toBe(false);
          }
        });
      });

      it("adding the only block of a field once, however often the + is pressed while it waits", async () => {
        start();
        tellForms();
        pointAt(grid);
        await settle();
        const asked = posted<{ type: string; path: string }>(VE_ROW_OPTIONS_REQUEST_TYPE).at(-1);
        postFromAdmin({
          options: { ...OPTIONS, blocks: [HERO_BLOCK] },
          requestId: asked?.requestId,
          type: VE_ROW_OPTIONS_ANSWER_TYPE,
        });
        await settle();

        await press(ROW_ACTIONS.addAfter);
        await press(ROW_ACTIONS.addAfter);
        await answerTemplates();

        expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(1);
      });

      it("asking again at the next look at the field when the admin could not tell, without keeping that for a minute", async () => {
        areTemplatesAnswered = false;
        templates = [LAUNCH_HERO];
        start();
        await pointAtRowOfAnOpenForm(grid);
        expect(templatesAsked()).toHaveLength(1);

        areTemplatesAnswered = true;
        pointAt(hero);
        await settle();
        await answerOptions();
        expect(templatesAsked()).toHaveLength(2);

        await press(ROW_ACTIONS.addAfter);
        expect(pickerTabs().map((tab) => tab.textContent)).toEqual(["Blocks", "Presets"]);
      });

      it("opening the picker of the blocks alone when the admin could not tell its templates", async () => {
        areTemplatesAnswered = false;
        templates = [LAUNCH_HERO];
        start();
        await pointAtRowOfAnOpenForm(grid);

        await press(ROW_ACTIONS.addAfter);
        await answerTemplates();

        expect(namesOfCards()).toEqual(["Hero", "Cards"]);
        expect(pickerShadow().querySelector<HTMLElement>('[role="tablist"]')?.hidden).toBe(true);
      });

      it("asking nothing and waiting for nothing next to an admin that knows no templates yet", async () => {
        templates = [LAUNCH_HERO];
        start();
        tellForms({ supports: ["rows"] });
        pointAt(grid);
        await settle();
        const asked = posted<{ type: string; path: string }>(VE_ROW_OPTIONS_REQUEST_TYPE).at(-1);
        postFromAdmin({
          options: OPTIONS,
          requestId: asked?.requestId,
          type: VE_ROW_OPTIONS_ANSWER_TYPE,
        });
        await settle();

        await press(ROW_ACTIONS.addAfter);

        expect(templatesAsked()).toEqual([]);
        expect(namesOfCards()).toEqual(["Hero", "Cards"]);
        expect(button(ROW_ACTIONS.addAfter).hasAttribute("aria-busy")).toBe(false);
      });

      it("not finding a template by its id, only by its name and by its block", async () => {
        templates = [LAUNCH_HERO, TEAM_CARDS];
        start();
        await pointAtRowOfAnOpenForm(grid);
        await press(ROW_ACTIONS.addAfter);
        const search = pickerShadow().querySelector("input") as HTMLInputElement;
        const find = (text: string) => {
          search.value = text;
          search.dispatchEvent(new Event("input", { bubbles: true }));
          return namesOfCards();
        };

        expect(find("t-1")).toEqual([]);
        expect(find("cards")).toEqual(["Cards", "Team"]);
      });

      it("asking again only after a while, not on every look at the field", async () => {
        start();
        await pointAtRowOfAnOpenForm(grid);
        pointAt(hero);
        await settle();
        await answerOptions();
        expect(templatesAsked()).toHaveLength(1);

        await vi.advanceTimersByTimeAsync(TEMPLATES_KEPT_MS + 1);
        pointAt(cta);
        await settle();
        await answerOptions();

        expect(templatesAsked()).toHaveLength(2);
      });
    });

    it("with a status that says Added and an Undo that removes the new row", async () => {
      start();
      await pointAtRowOfAnOpenForm(firstItem);
      await press(ROW_ACTIONS.addAfter);
      await answerOperation({ newRowId: "three", ok: true });

      expect(statusLabel()).toBe("Added");

      statusButton().click();
      await settle();

      expect(lastOperation()?.operation).toEqual({ rowId: "three", type: "remove" });
    });

    const addedSection = (rowId: string) => {
      const added = drawn(
        element(
          "section",
          element("h2", textOfRow("New", "layout.1.title", `layout.${rowId}.title`))
        ),
        200
      );
      added.scrollIntoView = vi.fn();
      return added;
    };

    it("following the new row once the page renders it", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, blocks: [HERO_BLOCK] });
      await press(ROW_ACTIONS.addBefore);
      await answerOperation({ newRowId: "added", ok: true });
      const added = addedSection("added");

      grid.before(added);
      await settle();
      await settle();

      expect(added.scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
    });

    describe("opening the new row in the form to be filled in", () => {
      const openedFields = () =>
        posted<{ type: string; path: string; key: string }>(VE_MESSAGE_TYPE);

      it("for a plain block, by its place and its id, once the form answered", async () => {
        start();
        await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, blocks: [HERO_BLOCK] });
        await press(ROW_ACTIONS.addBefore);
        expect(openedFields()).toEqual([]);

        await answerOperation({ newRowId: "added", ok: true });

        expect(openedFields()).toMatchObject([{ ...PAGE, key: "layout.added", path: "layout.1" }]);
      });

      it("not when the form refuses the row", async () => {
        start();
        await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, blocks: [HERO_BLOCK] });
        await press(ROW_ACTIONS.addBefore);
        await answerOperation({ ok: false, refusal: "limit" });

        expect(openedFields()).toEqual([]);
      });

      it("not when the page turns it off", async () => {
        start({ openAddedRows: false });
        await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, blocks: [HERO_BLOCK] });
        await press(ROW_ACTIONS.addBefore);
        await answerOperation({ newRowId: "added", ok: true });

        expect(openedFields()).toEqual([]);
      });
    });

    it("no longer waiting for a new row the page did not render in time", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, blocks: [HERO_BLOCK] });
      await press(ROW_ACTIONS.addBefore);
      await answerOperation({ newRowId: "added", ok: true });
      const added = addedSection("added");

      await vi.advanceTimersByTimeAsync(ROW_FOLLOWED_MS + 1);
      grid.before(added);
      await settle();
      await settle();

      expect(added.scrollIntoView).not.toHaveBeenCalled();
    });

    it("with no buttons for it next to an admin that adds no rows yet, in a full field, or where no block is offered", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, addsRows: false });
      expect(button(ROW_ACTIONS.addBefore).style.display).toBe("none");
      expect(button(ROW_ACTIONS.addAfter).style.display).toBe("none");

      pointAt(hero);
      await settle();
      await answerOptions({ ...OPTIONS, maxRows: 3 });
      expect(button(ROW_ACTIONS.addAfter).style.display).toBe("none");

      pointAt(cta);
      await settle();
      await answerOptions({ ...OPTIONS, blocks: [] });
      expect(button(ROW_ACTIONS.addAfter).style.display).toBe("none");
    });

    it("once for quick clicks on the +, the next only after the rows were told again", async () => {
      start();
      await pointAtRowOfAnOpenForm(firstItem, OPTIONS, { ...OPTIONS_OF_ITEMS, maxRows: 4 });

      await press(ROW_ACTIONS.addAfter);
      await press(ROW_ACTIONS.addAfter);
      await press(ROW_ACTIONS.addAfter);
      await answerOperation({ newRowId: "three", ok: true });

      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(1);

      await answerOptions(OPTIONS, {
        ...OPTIONS_OF_ITEMS,
        maxRows: 4,
        rowIds: ["one", "three", "two"],
      });
      await vi.advanceTimersByTimeAsync(ROWS_SHOWN_WITHIN_MS);
      await press(ROW_ACTIONS.addAfter);

      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(2);
    });

    describe("to an empty field inside a row", () => {
      let cards: HTMLElement;

      beforeEach(() => {
        cards = drawn(element("ul"), 300, 60);
        applyVisualEditingRows(cards, { collection: "pages", id: "7" }, "layout.1.cards", {
          key: "layout.grid.cards",
        });
        grid.append(cards);
      });

      const answerByPath = async (byPath: Record<string, VeRowOptions | null>) => {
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

      const NO_CARDS = { ...OPTIONS_OF_ITEMS, rowIds: [] };

      it("asks the form for the empty field and for the rows around it", async () => {
        start();
        tellForms();

        pointAt(cards);
        await settle();

        expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE)).toMatchObject([
          { path: "layout", rowId: "grid" },
          { key: "layout.grid.cards", path: "layout.1.cards" },
        ]);
      });

      it("shows the button of the empty field, with the parent row one press away", async () => {
        start();
        tellForms();
        pointAt(cards);
        await settle();
        await answerByPath({ layout: OPTIONS, "layout.1.cards": NO_CARDS });

        expect(button(ROW_ACTIONS.addBefore).getAttribute("aria-label")).toBe("Add a row");
        expect(button(ROW_ACTIONS.addBefore).style.display).toBe("inline-flex");
        expect(button(ROW_ACTIONS.parent).hidden).toBe(false);
        expect(button(ROW_ACTIONS.up).hidden).toBe(true);

        await press(ROW_ACTIONS.addBefore);
        expect(lastOperation()).toMatchObject({
          key: "layout.grid.cards",
          operation: { beside: null, side: "before", type: "add" },
          path: "layout.1.cards",
        });
      });

      it("goes to the row around it on Select the parent row, and stays there while the pointer stays", async () => {
        start();
        tellForms();
        pointAt(cards);
        await settle();
        await answerByPath({ layout: OPTIONS, "layout.1.cards": NO_CARDS });

        await press(ROW_ACTIONS.parent);
        pointAt(cards);
        await settle();
        await press(ROW_ACTIONS.down);

        expect(lastOperation()).toMatchObject({
          operation: { by: 1, rowId: "grid", type: "move" },
          path: "layout",
        });
      });

      it("shows the toolbar of the row around it when the field takes no row", async () => {
        start();
        tellForms();
        pointAt(cards);
        await settle();
        await answerByPath({
          layout: OPTIONS,
          "layout.1.cards": { ...NO_CARDS, canUpdate: false },
        });

        expect(button(ROW_ACTIONS.up).hidden).toBe(false);
        await press(ROW_ACTIONS.up);

        expect(lastOperation()?.operation).toEqual({ by: -1, rowId: "grid", type: "move" });
      });

      it("shows the toolbar of the row again once the pointer is on the rest of the row", async () => {
        start();
        tellForms();
        pointAt(cards);
        await settle();
        await answerByPath({ layout: OPTIONS, "layout.1.cards": NO_CARDS });

        pointAt(grid.querySelector("h2") as Element);
        await settle();

        expect(button(ROW_ACTIONS.up).hidden).toBe(false);
        expect(button(ROW_ACTIONS.addBefore).getAttribute("aria-label")).toBe("Add before");
      });
    });

    describe("to an empty field the page marked", () => {
      let sections: HTMLElement;
      const EMPTY = { ...OPTIONS, blocks: [HERO_BLOCK], rowIds: [] };
      const FEATURES = { ...PAGE, locale: "en", path: "features" };

      beforeEach(() => {
        sections = drawn(element("div"), 700, 80);
        applyVisualEditingRows(sections, { collection: "pages", id: "7" }, "features", {
          key: "features",
        });
        main.append(sections);
      });

      const answerFeatures = async (options: VeRowOptions | null) => {
        const asked = posted<{ type: string; path: string }>(VE_ROW_OPTIONS_REQUEST_TYPE).at(-1);
        postFromAdmin({
          options,
          requestId: asked?.requestId,
          type: VE_ROW_OPTIONS_ANSWER_TYPE,
        });
        await settle();
        await answerTemplates();
      };

      it("takes a click of the pointer on its + from anywhere, also after a press elsewhere: the + lies in the field it adds to", async () => {
        start();
        tellForms();
        pointAt(sections);
        await settle();
        await answerFeatures(EMPTY);

        document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
        const pressed = new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 });
        (layer() as Element).dispatchEvent(pressed);

        expect(pressed.defaultPrevented).toBe(false);
      });

      it("takes a click of the pointer on its + when the pointer came to it over the empty field, which has no row to come from", async () => {
        start();
        tellForms();
        pointAt(sections);
        await settle();
        await answerFeatures(EMPTY);

        moveOnto(layer() as Element);
        const pressed = new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 });
        (layer() as Element).dispatchEvent(pressed);

        expect(pressed.defaultPrevented).toBe(false);
      });

      it("asks the form for the field by its path and key, without a row", async () => {
        start();
        tellForms();

        pointAt(sections);
        await settle();

        expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE).at(-1)).toEqual({
          ...FEATURES,
          key: "features",
          requestId: expect.any(String),
          type: VE_ROW_OPTIONS_REQUEST_TYPE,
        });
      });

      it("offers no parent row for a field at the top of its document, though the element lies inside a row of another field", async () => {
        hero.append(sections);
        start();
        tellForms();
        pointAt(sections);
        await settle();
        await answerFeatures(EMPTY);

        expect(button(ROW_ACTIONS.addBefore).style.display).toBe("inline-flex");
        expect(toolbar().style.display).toBe("none");
        expect(button(ROW_ACTIONS.parent).hidden).toBe(true);
      });

      it("shows one button inside it and adds the first row beside no row", async () => {
        start();
        tellForms();
        pointAt(sections);
        await settle();
        await answerFeatures(EMPTY);

        expect(frame().style.display).toBe("block");
        expect(toolbar().style.display).toBe("none");
        expect(button(ROW_ACTIONS.addBefore).style.display).toBe("inline-flex");
        expect(button(ROW_ACTIONS.addBefore).getAttribute("aria-label")).toBe("Add a row");

        await press(ROW_ACTIONS.addBefore);

        expect(lastOperation()).toMatchObject({
          ...FEATURES,
          key: "features",
          operation: { beside: null, blockType: "hero", side: "before", type: "add" },
        });
      });

      it("adds at the end of a field whose rows are all hidden, which the page shows none of", async () => {
        start();
        tellForms();
        pointAt(sections);
        await settle();
        await answerFeatures({
          ...EMPTY,
          hidableRowIds: ["a", "b"],
          hiddenRowIds: ["a", "b"],
          rowIds: ["a", "b"],
        });

        expect(frame().style.display).toBe("block");
        expect(button(ROW_ACTIONS.addBefore).style.display).toBe("inline-flex");

        await press(ROW_ACTIONS.addBefore);

        expect(lastOperation()).toMatchObject({
          ...FEATURES,
          operation: { beside: "b", blockType: "hero", side: "after", type: "add" },
        });
      });

      it("shows nothing over a field that holds rows that are not hidden, such as ones the page renders unmarked or a filtered list", async () => {
        start();
        tellForms();
        pointAt(sections);
        await settle();

        await answerFeatures({ ...EMPTY, rowIds: ["a", "b"] });
        expect(button(ROW_ACTIONS.addBefore).style.display).toBe("none");
        expect(frame().style.display).toBe("none");

        pointAt(hero);
        pointAt(sections);
        await settle();
        await answerFeatures({
          ...EMPTY,
          hidableRowIds: ["a", "b"],
          hiddenRowIds: ["a"],
          rowIds: ["a", "b"],
        });
        expect(button(ROW_ACTIONS.addBefore).style.display).toBe("none");
      });

      it("shows nothing for a field that takes no row or that the form does not know", async () => {
        start();
        tellForms();
        pointAt(sections);
        await settle();

        await answerFeatures({ ...EMPTY, canUpdate: false });
        expect(button(ROW_ACTIONS.addBefore).style.display).toBe("none");

        pointAt(hero);
        pointAt(sections);
        await settle();
        await answerFeatures(null);
        expect(button(ROW_ACTIONS.addBefore).style.display).toBe("none");
      });

      it("offers no Undo for the first row of a field that may not hold fewer rows than one", async () => {
        start();
        tellForms();
        pointAt(sections);
        await settle();
        await answerFeatures({ ...EMPTY, minRows: 1 });

        await press(ROW_ACTIONS.addBefore);
        await answerOperation({ newRowId: "first", ok: true });

        expect(statusLabel()).toBe("Added");
        expect(statusButton().hidden).toBe(true);
      });

      it("leaves the element of a field that holds rows alone: the toolbar of the row stays for a while, and nothing is asked", async () => {
        const row = drawn(
          element(
            "section",
            element("h2", textOfRow("One", "features.0.title", "features.a.title"))
          ),
          700,
          60
        );
        sections.append(row);
        start();
        tellForms();
        pointAt(row);
        await settle();
        await answerFeatures({ ...EMPTY, rowIds: ["a", "b"] });
        expect(isToolbarShown()).toBe(true);
        const asked = posted(VE_ROW_OPTIONS_REQUEST_TYPE).length;

        pointAt(sections);
        await settle();

        expect(isToolbarShown()).toBe(true);
        expect(frame().style.display).toBe("block");
        expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE)).toHaveLength(asked);

        await vi.advanceTimersByTimeAsync(ROW_CLEAR_GRACE_MS);
        expect(isToolbarShown()).toBe(false);
      });

      it("shows the toolbar of a row inside it, not the button of the empty field", async () => {
        const row = drawn(
          element(
            "section",
            element("h2", textOfRow("One", "features.0.title", "features.a.title"))
          ),
          700,
          60
        );
        sections.append(row);
        start();
        tellForms();

        pointAt(row);
        await settle();

        expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE).at(-1)).toMatchObject({
          path: "features",
          rowId: "a",
        });
      });

      it("hides the button once the pointer left the field for a while", async () => {
        const aside = element("aside", "Elsewhere");
        document.body.append(aside);
        start();
        tellForms();
        pointAt(sections);
        await settle();
        await answerFeatures(EMPTY);

        pointAt(aside);
        await vi.advanceTimersByTimeAsync(ROW_CLEAR_GRACE_MS);

        expect(button(ROW_ACTIONS.addBefore).style.display).toBe("none");
      });
    });
  });

  describe("hide and show a row", () => {
    const WITH_VISIBILITY: VeRowOptions = {
      ...OPTIONS,
      hidableRowIds: ["hero", "grid"],
      hiddenRowIds: ["grid"],
    };

    const lastOperation = () => posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE).at(-1);

    const isFramedAsHidden = () => frame().hasAttribute(DATA_VE_ROW_HIDDEN_FRAME_ATTR);

    it("offering Hide for a row whose field the form says can be hidden, and posting it", async () => {
      start();
      await pointAtRowOfAnOpenForm(hero, WITH_VISIBILITY);

      expect(button(ROW_ACTIONS.visibility).hidden).toBe(false);
      expect(button(ROW_ACTIONS.visibility).getAttribute("aria-label")).toBe("Hide");
      expect(isFramedAsHidden()).toBe(false);

      await press(ROW_ACTIONS.visibility);

      expect(lastOperation()).toMatchObject({
        ...LAYOUT,
        operation: { hidden: true, rowId: "hero", type: "setVisibility" },
      });
    });

    it("saying Hidden with an Undo that shows the row again", async () => {
      start();
      await pointAtRowOfAnOpenForm(hero, WITH_VISIBILITY);
      await press(ROW_ACTIONS.visibility);
      await answerOperation({ ok: true });

      expect(statusLabel()).toBe("Hidden");

      statusButton().click();
      await settle();

      expect(lastOperation()?.operation).toEqual({
        hidden: false,
        rowId: "hero",
        type: "setVisibility",
      });
    });

    it("offering Show, in a frame of its own look, for a row the form says is hidden, whatever the page marked", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid, WITH_VISIBILITY);

      expect(button(ROW_ACTIONS.visibility).getAttribute("aria-label")).toBe("Show");
      expect(isFramedAsHidden()).toBe(true);

      await press(ROW_ACTIONS.visibility);

      expect(lastOperation()?.operation).toEqual({
        hidden: false,
        rowId: "grid",
        type: "setVisibility",
      });
    });

    it("offering Show at once after a Hide, before the form told its rows again", async () => {
      start();
      await pointAtRowOfAnOpenForm(hero, WITH_VISIBILITY);

      await press(ROW_ACTIONS.visibility);

      expect(button(ROW_ACTIONS.visibility).getAttribute("aria-label")).toBe("Show");
      expect(isFramedAsHidden()).toBe(true);
    });

    it("hides once for a double click, the second press not showing the row again at once", async () => {
      start();
      await pointAtRowOfAnOpenForm(hero, WITH_VISIBILITY);

      await press(ROW_ACTIONS.visibility);
      await answerOperation();
      await answerOptions({ ...WITH_VISIBILITY, hiddenRowIds: ["hero"] });
      await vi.advanceTimersByTimeAsync(100);
      await press(ROW_ACTIONS.visibility);

      expect(posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE)).toMatchObject([
        { operation: { hidden: true, rowId: "hero", type: "setVisibility" } },
      ]);
    });

    it("saying that the copy of a hidden row is hidden as well, since the page may show nothing of it", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid, WITH_VISIBILITY);
      await press(ROW_ACTIONS.duplicate);
      await answerOperation({ newRowId: "copy", ok: true });

      expect(statusLabel()).toBe("Duplicated, hidden");

      pointAt(hero);
      await settle();
      await answerOptions({ ...WITH_VISIBILITY, rowIds: ["hero", "grid", "copy", "cta"] });
      await vi.advanceTimersByTimeAsync(ROWS_SHOWN_WITHIN_MS);
      await press(ROW_ACTIONS.duplicate);
      await answerOperation({ newRowId: "second", ok: true });

      expect(statusLabel()).toBe("Duplicated");
    });

    it("offering neither for a row without the field, and nothing but the other actions", async () => {
      start();
      await pointAtRowOfAnOpenForm(cta, WITH_VISIBILITY);

      expect(button(ROW_ACTIONS.visibility).hidden).toBe(true);
      expect(isToolbarShown()).toBe(true);
    });

    it("taking the placeholder the page marked as hidden for a row as any other, shown or hidden as the form tells", async () => {
      applyVisualEditingRow(cta, { collection: "pages", id: 7 }, "layout", "cta", { hidden: true });
      start();
      await pointAtRowOfAnOpenForm(cta, WITH_VISIBILITY);

      expect(isToolbarShown()).toBe(true);
      expect(isFramedAsHidden()).toBe(false);
      expect(button(ROW_ACTIONS.visibility).hidden).toBe(true);

      pointAt(hero);
      await settle();
      pointAt(cta);
      await settle();
      await answerOptions({ ...WITH_VISIBILITY, hidableRowIds: ["cta"], hiddenRowIds: ["cta"] });

      expect(isFramedAsHidden()).toBe(true);
      expect(button(ROW_ACTIONS.visibility).getAttribute("aria-label")).toBe("Show");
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

  it("mark no row for options that are answered once rows are no longer edited", async () => {
    start();
    tellForms();
    pointAt(hero);
    await settle();

    ctx = { ...ctx, mode: "off" };
    overlay.applyMode();
    await answerOptions();

    expect(document.querySelector(`[${DATA_VE_ROW_ACTIVE_ATTR}]`)).toBeNull();
  });

  it("open no picker for templates that are late once the overlay is gone", async () => {
    start();
    tellForms();
    pointAt(grid);
    await settle();
    const asked = posted<{ type: string; path: string }>(VE_ROW_OPTIONS_REQUEST_TYPE).at(-1);
    postFromAdmin({
      options: OPTIONS,
      requestId: asked?.requestId,
      type: VE_ROW_OPTIONS_ANSWER_TYPE,
    });
    await settle();
    await press(ROW_ACTIONS.addAfter);

    overlay.dispose();
    await vi.advanceTimersByTimeAsync(TEMPLATES_WAIT_MS);

    expect(document.querySelector(`[${DATA_VE_BLOCK_PICKER_ATTR}]`)).toBeNull();
    start();
  });

  it("show no status for an operation that ends once the overlay is gone", async () => {
    start();
    await pointAtRowOfAnOpenForm(grid);
    await press(ROW_ACTIONS.up);

    overlay.dispose();
    await vi.advanceTimersByTimeAsync(ROW_ANSWER_TIME_LIMIT_MS);

    expect(document.querySelector(`[${DATA_VE_SAVE_STATUS_ATTR}]`)).toBeNull();
    start();
  });
});
