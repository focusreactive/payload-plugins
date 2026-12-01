import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Overlay, OverlayCtx } from "../../src/client/createOverlay";
import type { VeRowOperationMessage, VeRowOptions } from "../../src/shared/protocol";

import { createOverlay } from "../../src/client/createOverlay";
import { ROW_ANSWER_TIME_LIMIT_MS } from "../../src/client/inlineEditing/adminEditChannel";
import { DATA_VE_SAVE_STATUS_ATTR } from "../../src/client/inlineEditing/saveStatus";
import { DATA_VE_EDITING_ATTR } from "../../src/client/inlineEditing/textEditing";
import { ROW_CLEAR_GRACE_MS } from "../../src/client/rows/rowEditing";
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

const pointAt = (target: Element) =>
  target.dispatchEvent(new MouseEvent("pointermove", { bubbles: true }));

const status = () => document.querySelector(`[${DATA_VE_SAVE_STATUS_ATTR}]`)?.shadowRoot;

const statusLabel = () => status()?.querySelector("span")?.textContent;

const statusButton = () => status()?.querySelector("button") as HTMLButtonElement;

const settle = () => vi.advanceTimersByTimeAsync(0);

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

  const answerOptions = async (options: VeRowOptions | null = OPTIONS) => {
    const asked = posted(VE_ROW_OPTIONS_REQUEST_TYPE).at(-1);
    postFromAdmin({ options, requestId: asked?.requestId, type: VE_ROW_OPTIONS_ANSWER_TYPE });
    await settle();
  };

  const answerOperation = async (answer: object = { ok: true }) => {
    const asked = posted(VE_ROW_OPERATION_TYPE).at(-1);
    postFromAdmin({ ...answer, requestId: asked?.requestId, type: VE_ROW_OPERATION_ANSWER_TYPE });
    await settle();
  };

  const pointAtRowOfAnOpenForm = async (target: Element, options?: VeRowOptions | null) => {
    tellForms();
    pointAt(target);
    await settle();
    await answerOptions(options);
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
    it("for a row of the document whose form is open next to an admin that supports rows", async () => {
      start();
      tellForms();

      pointAt(hero);
      await settle();

      expect(isToolbarShown()).toBe(true);
      expect(frame().style.display).toBe("block");
      expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE)).toMatchObject([{ ...LAYOUT, rowId: "hero" }]);
    });

    it("with every button disabled until the form told the rows of the field", async () => {
      start();
      tellForms();
      pointAt(grid);
      await settle();

      expect(button(ROW_ACTIONS.up).disabled).toBe(true);
      expect(button(ROW_ACTIONS.remove).disabled).toBe(true);

      await answerOptions();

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

    it("with nothing to do for an editor who may not update the field or for a read-only field", async () => {
      start();

      await pointAtRowOfAnOpenForm(grid, { ...OPTIONS, canUpdate: false });
      expect(button(ROW_ACTIONS.up).disabled).toBe(true);
      expect(button(ROW_ACTIONS.remove).disabled).toBe(true);

      pointAt(hero);
      await settle();
      await answerOptions({ ...OPTIONS, readOnly: true });
      expect(button(ROW_ACTIONS.down).disabled).toBe(true);
    });

    it("for the innermost row under the pointer, with a button that selects its parent", async () => {
      start();
      await pointAtRowOfAnOpenForm(firstItem, {
        ...OPTIONS,
        kind: "array",
        rowIds: ["one", "two"],
      });

      expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE).at(-1)).toMatchObject({
        path: "layout.1.items",
        rowId: "one",
      });
      expect(button(ROW_ACTIONS.parent).hidden).toBe(false);

      button(ROW_ACTIONS.parent).click();
      await settle();

      expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE).at(-1)).toMatchObject({
        path: "layout",
        rowId: "grid",
      });
      expect(button(ROW_ACTIONS.parent).hidden).toBe(true);
    });

    it("keeping the selected parent while the pointer stays in the same inner row", async () => {
      start();
      await pointAtRowOfAnOpenForm(firstItem);
      button(ROW_ACTIONS.parent).click();
      await settle();
      await answerOptions();

      pointAt(firstItem);
      await settle();
      button(ROW_ACTIONS.down).click();

      expect(posted<VeRowOperationMessage>(VE_ROW_OPERATION_TYPE).at(-1)).toMatchObject({
        operation: { by: 1, rowId: "grid", type: "move" },
        path: "layout",
      });
    });

    it("for a row the page marked that holds no text", async () => {
      const picture = drawn(element("section", element("img")), 600);
      applyVisualEditingRow(picture, { collection: "pages", id: "7" }, "layout", "picture");
      main.append(picture);
      start();
      tellForms();

      pointAt(picture);
      await settle();

      expect(isToolbarShown()).toBe(true);
      expect(posted(VE_ROW_OPTIONS_REQUEST_TYPE)).toMatchObject([{ ...LAYOUT, rowId: "picture" }]);
    });
  });

  describe("are not offered", () => {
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

      pointAt(aside);
      await vi.advanceTimersByTimeAsync(ROW_CLEAR_GRACE_MS - 1);
      expect(isToolbarShown()).toBe(true);

      await vi.advanceTimersByTimeAsync(1);
      expect(isToolbarShown()).toBe(false);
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

      button(ROW_ACTIONS.up).click();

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

    it("one at a time", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);

      button(ROW_ACTIONS.up).click();
      button(ROW_ACTIONS.up).click();
      button(ROW_ACTIONS.duplicate).click();

      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(1);

      await answerOperation();
      button(ROW_ACTIONS.duplicate).click();

      expect(posted(VE_ROW_OPERATION_TYPE)).toHaveLength(2);
    });

    it("with a status that says what was done and asks the rows of the field again", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);
      const askedBefore = posted(VE_ROW_OPTIONS_REQUEST_TYPE).length;

      button(ROW_ACTIONS.down).click();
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
      button(ROW_ACTIONS.down).click();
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

    it("as a removal only after the editor confirmed it, undone by the token the form answered", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);

      button(ROW_ACTIONS.remove).click();
      expect(posted(VE_ROW_OPERATION_TYPE)).toEqual([]);

      button(ROW_ACTIONS.confirmRemoval).click();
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
      button(ROW_ACTIONS.duplicate).click();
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
      button(ROW_ACTIONS.down).click();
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
      button(ROW_ACTIONS.down).click();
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
      button(ROW_ACTIONS.down).click();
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

      button(ROW_ACTIONS.up).click();
      await answerOperation({ ok: false, refusal: "changed" });

      expect(statusLabel()).toBe("Changed elsewhere, reload the page");
      expect(statusButton().textContent).toBe("Reload");
    });

    it("and said to have failed when the admin does not answer in time", async () => {
      start();
      await pointAtRowOfAnOpenForm(grid);

      button(ROW_ACTIONS.up).click();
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
