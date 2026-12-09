import type { Mock } from "vitest";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RowToolbar, RowToolbarActions } from "../../src/client/rows/rowToolbar";
import type { VeRowOptions } from "../../src/shared/protocol";

import {
  availabilityOf,
  canAct,
  NO_ROW_ACTIONS,
  optionsAfter,
  takesNewRow,
} from "../../src/client/rows/rowAvailability";
import {
  createRowToolbar,
  DATA_VE_ROW_ACTION_ATTR,
  DATA_VE_ROW_FRAME_ATTR,
  DATA_VE_ROW_HIDDEN_FRAME_ATTR,
  DATA_VE_ROW_OWNER_ATTR,
  HIDE_LABEL,
  ROW_ACTIONS,
  ROWS_LAYER,
  SHOW_LABEL,
} from "../../src/client/rows/rowToolbar";

import { DATA_VE_ACTION_ATTR, LABEL_CLASS } from "../../src/client/overlay/constants";
import { placeOnEdge, placeRowToolbar } from "../../src/client/rows/rowToolbarPlace";

import { measuredPage } from "../support/measuredPage";

const EVERY_ACTION = {
  add: true,
  down: true,
  duplicate: true,
  hasParent: false,
  remove: true,
  up: true,
};

const OPTIONS: VeRowOptions = {
  addsRows: true,
  blocks: [{ label: "Hero", slug: "hero" }],
  canUpdate: true,
  hidableRowIds: [],
  hiddenRowIds: [],
  isSortable: true,
  kind: "blocks",
  maxRows: null,
  minRows: 0,
  readOnly: false,
  rowIds: ["a", "b", "c"],
};

const shadowOfTheLayer = () =>
  document.querySelector(`[data-ve-layer="${ROWS_LAYER}"]`)?.shadowRoot as ShadowRoot;

const button = (action: string) =>
  shadowOfTheLayer().querySelector<HTMLButtonElement>(
    `[${DATA_VE_ROW_ACTION_ATTR}="${action}"]`
  ) as HTMLButtonElement;

const toolbarElement = () =>
  shadowOfTheLayer().querySelector<HTMLElement>('[role="toolbar"]') as HTMLElement;

const frameElement = () =>
  shadowOfTheLayer().querySelector<HTMLElement>(`[${DATA_VE_ROW_FRAME_ATTR}]`) as HTMLElement;

const [rowActionsGroup, confirmationGroup] = [0, 1].map(
  (position) => () =>
    shadowOfTheLayer().querySelectorAll<HTMLElement>('[role="group"]')[position] as HTMLElement
) as [() => HTMLElement, () => HTMLElement];

const press = (key: string) => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key });
  (shadowOfTheLayer().activeElement ?? toolbarElement()).dispatchEvent(event);
  return event;
};

describe("which actions a row offers", () => {
  it("offers nothing before the owner of the document told the rows of the field", () => {
    expect(availabilityOf(null, "a")).toEqual(NO_ROW_ACTIONS);
  });

  it("moves the first row only down and the last one only up", () => {
    expect(availabilityOf(OPTIONS, "a")).toMatchObject({ down: true, up: false });
    expect(availabilityOf(OPTIONS, "b")).toMatchObject({ down: true, up: true });
    expect(availabilityOf(OPTIONS, "c")).toMatchObject({ down: false, up: true });
  });

  it("moves no row of a field that cannot be sorted, and still duplicates and removes", () => {
    expect(availabilityOf({ ...OPTIONS, isSortable: false }, "b")).toEqual({
      add: true,
      down: false,
      duplicate: true,
      remove: true,
      up: false,
      visibility: null,
    });
  });

  it("adds a row beside a row of a field that takes one more", () => {
    expect(availabilityOf(OPTIONS, "b").add).toBe(true);
    expect(availabilityOf({ ...OPTIONS, blocks: [], kind: "array" }, "b").add).toBe(true);
  });

  it("adds no row to a full field, to a blocks field that offers no block, or next to an admin that adds none", () => {
    expect(availabilityOf({ ...OPTIONS, maxRows: 3 }, "b").add).toBe(false);
    expect(availabilityOf({ ...OPTIONS, blocks: [] }, "b").add).toBe(false);
    expect(availabilityOf({ ...OPTIONS, addsRows: false }, "b").add).toBe(false);
    expect(takesNewRow({ ...OPTIONS, readOnly: true })).toBe(false);
    expect(takesNewRow({ ...OPTIONS, canUpdate: false })).toBe(false);
    expect(takesNewRow(null)).toBe(false);
  });

  it("takes a limit of no rows as no limit, as Payload does", () => {
    expect(availabilityOf({ ...OPTIONS, maxRows: 0 }, "b")).toMatchObject({
      add: true,
      duplicate: true,
    });
  });

  it("duplicates no row of a field that is full", () => {
    expect(availabilityOf({ ...OPTIONS, maxRows: 3 }, "b").duplicate).toBe(false);
    expect(availabilityOf({ ...OPTIONS, maxRows: 4 }, "b").duplicate).toBe(true);
  });

  it("removes no row of a field that holds its fewest rows", () => {
    expect(availabilityOf({ ...OPTIONS, minRows: 3 }, "b").remove).toBe(false);
    expect(availabilityOf({ ...OPTIONS, minRows: 2 }, "b").remove).toBe(true);
  });

  it("offers nothing to an editor who may not update the field", () => {
    expect(availabilityOf({ ...OPTIONS, canUpdate: false }, "b")).toEqual(NO_ROW_ACTIONS);
  });

  it("offers nothing for a read-only field", () => {
    expect(availabilityOf({ ...OPTIONS, readOnly: true }, "b")).toEqual(NO_ROW_ACTIONS);
  });

  it("offers nothing for a row the field no longer holds", () => {
    expect(availabilityOf(OPTIONS, "gone")).toEqual(NO_ROW_ACTIONS);
  });
});

describe("hiding and showing a row, as its field tells", () => {
  const WITH_VISIBILITY = { ...OPTIONS, hidableRowIds: ["a", "b"], hiddenRowIds: ["b"] };

  it("offers to hide a row that is shown and to show one that is hidden, and neither for a row without the field", () => {
    expect(availabilityOf(WITH_VISIBILITY, "a").visibility).toBe("hide");
    expect(availabilityOf(WITH_VISIBILITY, "b").visibility).toBe("show");
    expect(availabilityOf(WITH_VISIBILITY, "c").visibility).toBeNull();
  });

  it("offers neither where the editor may not change the rows", () => {
    expect(availabilityOf({ ...WITH_VISIBILITY, canUpdate: false }, "a").visibility).toBeNull();
    expect(availabilityOf({ ...WITH_VISIBILITY, readOnly: true }, "b").visibility).toBeNull();
  });

  it("counts a row that can only be hidden as one that can do something", () => {
    const onlyHidable = availabilityOf(
      { ...WITH_VISIBILITY, isSortable: false, maxRows: 3, minRows: 3 },
      "a"
    );

    expect(onlyHidable).toMatchObject({ add: false, duplicate: false, remove: false });
    expect(canAct(onlyHidable)).toBe(true);
  });

  it("expects the row hidden or shown after the operation, and offers the other one then", () => {
    const hidden = optionsAfter(WITH_VISIBILITY, {
      hidden: true,
      rowId: "a",
      type: "setVisibility",
    });
    const shown = optionsAfter(WITH_VISIBILITY, {
      hidden: false,
      rowId: "b",
      type: "setVisibility",
    });

    expect(hidden?.hiddenRowIds).toEqual(["b", "a"]);
    expect(shown?.hiddenRowIds).toEqual([]);
    expect(hidden?.rowIds).toEqual(WITH_VISIBILITY.rowIds);
  });

  it("expects nothing of hiding a hidden row, showing a shown one, or a row without the field", () => {
    expect(
      optionsAfter(WITH_VISIBILITY, { hidden: true, rowId: "b", type: "setVisibility" })
    ).toBeNull();
    expect(
      optionsAfter(WITH_VISIBILITY, { hidden: false, rowId: "a", type: "setVisibility" })
    ).toBeNull();
    expect(
      optionsAfter(WITH_VISIBILITY, { hidden: true, rowId: "c", type: "setVisibility" })
    ).toBeNull();
  });

  it("forgets a removed row among the hidden ones", () => {
    const left = optionsAfter(WITH_VISIBILITY, { rowId: "b", type: "remove" });

    expect(left).toMatchObject({ hidableRowIds: ["a"], hiddenRowIds: [] });
  });
});

describe("the rows a field is expected to hold after an operation", () => {
  it("has the moved row one place further", () => {
    expect(optionsAfter(OPTIONS, { by: 1, rowId: "a", type: "move" })?.rowIds).toEqual([
      "b",
      "a",
      "c",
    ]);
    expect(optionsAfter(OPTIONS, { by: -1, rowId: "c", type: "move" })?.rowIds).toEqual([
      "a",
      "c",
      "b",
    ]);
  });

  it("has one row more after the duplicated one, so a full field offers no further copy", () => {
    const expected = optionsAfter({ ...OPTIONS, maxRows: 4 }, { rowId: "b", type: "duplicate" });

    expect(expected?.rowIds).toHaveLength(4);
    expect(expected?.rowIds.slice(0, 2)).toEqual(["a", "b"]);
    expect(expected?.rowIds.at(-1)).toBe("c");
    expect(availabilityOf(expected, "b").duplicate).toBe(false);
  });

  it("has one row more where a row is added, so a full field offers no further one", () => {
    const after = optionsAfter(
      { ...OPTIONS, maxRows: 4 },
      { beside: "a", blockType: "hero", side: "after", type: "add" }
    );
    const before = optionsAfter(OPTIONS, { beside: "a", side: "before", type: "add" });

    expect(after?.rowIds).toHaveLength(4);
    expect(after?.rowIds[0]).toBe("a");
    expect(after?.rowIds.slice(2)).toEqual(["b", "c"]);
    expect(takesNewRow(after)).toBe(false);
    expect(before?.rowIds.slice(1)).toEqual(["a", "b", "c"]);
  });

  it("has its first row after an addition to an empty field", () => {
    const empty = { ...OPTIONS, rowIds: [] };

    expect(optionsAfter(empty, { beside: null, side: "before", type: "add" })?.rowIds).toHaveLength(
      1
    );
  });

  it("is nothing for an addition beside a row that is gone, beside no row of a field with rows, or to a full field", () => {
    expect(optionsAfter(OPTIONS, { beside: "gone", side: "after", type: "add" })).toBeNull();
    expect(optionsAfter(OPTIONS, { beside: null, side: "after", type: "add" })).toBeNull();
    expect(
      optionsAfter({ ...OPTIONS, maxRows: 3 }, { beside: "a", side: "after", type: "add" })
    ).toBeNull();
  });

  it("no longer has the removed row", () => {
    expect(optionsAfter(OPTIONS, { rowId: "b", type: "remove" })?.rowIds).toEqual(["a", "c"]);
  });

  it("is nothing for an operation the row cannot do or a field whose rows are not known", () => {
    expect(optionsAfter(OPTIONS, { by: -1, rowId: "a", type: "move" })).toBeNull();
    expect(optionsAfter({ ...OPTIONS, minRows: 3 }, { rowId: "b", type: "remove" })).toBeNull();
    expect(optionsAfter(null, { rowId: "b", type: "remove" })).toBeNull();
    expect(optionsAfter(OPTIONS, { token: "t-1", type: "restore" })).toBeNull();
  });

  it("tells a row that can do something from one that can do nothing", () => {
    expect(canAct(availabilityOf(OPTIONS, "b"))).toBe(true);
    expect(canAct(NO_ROW_ACTIONS)).toBe(false);
  });
});

describe("where the toolbar of a row goes", () => {
  const TOOLBAR = { height: 28, width: 120 };
  const VIEWPORT = { height: 800, width: 1000 };
  const ROW = new DOMRect(40, 100, 600, 300);

  const placed = (overrides: Partial<Parameters<typeof placeRowToolbar>[0]> = {}) =>
    placeRowToolbar({
      covers: [],
      frameWidth: 1,
      obstacles: [],
      target: ROW,
      toolbar: TOOLBAR,
      viewport: VIEWPORT,
      ...overrides,
    });

  it("goes below a narrow row rather than far aside of it, when what is in its way leaves no place at the row", () => {
    const narrowRow = new DOMRect(700, 40, 80, 24);
    const toggle = new DOMRect(800, 16, 180, 32);

    const { left, top } = placeRowToolbar({
      covers: [],
      frameWidth: 1,
      obstacles: [toggle],
      target: narrowRow,
      toolbar: { height: 28, width: 260 },
      viewport: { height: 800, width: 1000 },
    });

    expect(left).toBe(699);
    expect(top).toBe(65);
  });

  it("is above the left corner of the frame", () => {
    expect(placed()).toEqual({ isMovedAside: false, left: 39, side: "above", top: 71 });
  });

  it("hangs inside the frame under a sticky header that takes the room above", () => {
    expect(placed({ covers: [new DOMRect(0, 0, 1000, 90)] })).toMatchObject({
      side: "inside",
      top: 99,
    });
  });

  it("goes below a row too short to hold it inside", () => {
    expect(placed({ target: new DOMRect(40, 10, 600, 30) })).toMatchObject({
      side: "below",
      top: 41,
    });
  });

  it("stays in the window for a row that ends past its right or begins before its left edge", () => {
    expect(placed({ target: new DOMRect(950, 100, 200, 300) }).left).toBe(880);
    expect(placed({ target: new DOMRect(-50, 100, 200, 300) }).left).toBe(0);
  });

  it("keeps its corner beside something that does not touch it", () => {
    expect(placed({ obstacles: [new DOMRect(200, 72, 60, 24)] })).toMatchObject({
      isMovedAside: false,
      left: 39,
    });
  });

  it("moves to the right of what lies over it", () => {
    expect(placed({ obstacles: [new DOMRect(100, 72, 60, 24)] })).toEqual({
      isMovedAside: true,
      left: 164,
      side: "above",
      top: 71,
    });
  });

  it("moves to the left of it when the window ends on the right", () => {
    const place = placed({
      obstacles: [new DOMRect(900, 12, 100, 24)],
      target: new DOMRect(850, 40, 150, 300),
    });

    expect(place).toMatchObject({ isMovedAside: true, left: 776, top: 11 });
  });

  it("moves above or below it when neither side is free", () => {
    const narrow = { height: 800, width: 130 };
    const above = placed({
      obstacles: [new DOMRect(0, 72, 130, 24)],
      target: new DOMRect(0, 100, 130, 300),
      viewport: narrow,
    });
    const below = placed({
      obstacles: [new DOMRect(0, 0, 130, 60)],
      target: new DOMRect(0, 40, 130, 300),
      viewport: narrow,
    });

    expect(above).toMatchObject({ isMovedAside: true, left: 0, top: 40 });
    expect(below).toMatchObject({ isMovedAside: true, left: 0, top: 64 });
  });

  it("goes below a narrow row whose badge takes its corner, rather than far aside of it or above the badge", () => {
    const narrowRow = new DOMRect(500, 100, 60, 24);
    const badge = new DOMRect(510, 72, 50, 24);

    const { left, top } = placed({
      obstacles: [badge],
      target: narrowRow,
      toolbar: { height: 28, width: 160 },
    });

    expect({ left, top }).toEqual({ left: 499, top: 125 });
  });

  it("goes below a short row before it goes above or aside of what is in its way", () => {
    const wide = new DOMRect(40, 60, 900, 40);
    const { left, top } = placed({ obstacles: [wide], target: new DOMRect(300, 100, 80, 24) });

    expect({ left, top }).toEqual({ left: 299, top: 125 });
  });

  it("never lies over the badge and the button of an image at once", () => {
    const obstacles = [new DOMRect(100, 72, 60, 24), new DOMRect(164, 72, 110, 24)];
    const { left, top } = placed({ obstacles });
    const box = new DOMRect(left, top, TOOLBAR.width, TOOLBAR.height);

    for (const obstacle of obstacles) {
      const isApart =
        box.right <= obstacle.left ||
        obstacle.right <= box.left ||
        box.bottom <= obstacle.top ||
        obstacle.bottom <= box.top;
      expect(isApart).toBe(true);
    }
  });
});

describe("where a button on the edge of the frame of a row goes", () => {
  const PLUS = { height: 22, width: 22 };
  const VIEWPORT = { height: 800, width: 1000 };
  const ROW = new DOMRect(40, 100, 600, 300);

  const placed = (overrides: Partial<Parameters<typeof placeOnEdge>[0]> = {}) =>
    placeOnEdge({
      edge: "top",
      obstacles: [],
      size: PLUS,
      target: ROW,
      viewport: VIEWPORT,
      ...overrides,
    });

  it("is the middle of the top edge, half outside the row", () => {
    expect(placed()).toEqual({ left: 329, top: 89 });
  });

  it("is the middle of the bottom edge", () => {
    expect(placed({ edge: "bottom" })).toEqual({ left: 329, top: 389 });
  });

  it("is the middle of the row for an empty field", () => {
    expect(placed({ edge: "middle" })).toEqual({ left: 329, top: 239 });
  });

  it("is half outside a wide row on its side edges, and wholly outside a narrow one, so it covers no letter of a short label", () => {
    const narrow = new DOMRect(400, 100, 80, 24);

    expect(placed({ edge: "left" })?.left).toBe(29);
    expect(placed({ edge: "right" })?.left).toBe(629);
    expect(placed({ edge: "left", target: narrow })?.left).toBe(378);
    expect(placed({ edge: "right", target: narrow })?.left).toBe(480);
  });

  it("is the middle of the part of the row the window shows", () => {
    const wide = new DOMRect(-200, 100, 2000, 300);
    const tall = new DOMRect(40, -100, 600, 2000);

    expect(placed({ target: wide })?.left).toBe(489);
    expect(placed({ edge: "middle", target: tall })?.top).toBe(389);
  });

  it("stays in the window for an edge that lies on the edge of the window", () => {
    expect(placed({ target: new DOMRect(40, 0, 600, 300) })?.top).toBe(0);
    expect(placed({ edge: "bottom", target: new DOMRect(40, 500, 600, 300) })?.top).toBe(778);
  });

  it("is nowhere for an edge outside the window", () => {
    expect(placed({ target: new DOMRect(40, -100, 600, 300) })).toBeNull();
    expect(placed({ edge: "bottom", target: new DOMRect(40, 600, 600, 300) })).toBeNull();
  });

  it("moves along the edge, to the right of what lies over its middle, or to the left of it", () => {
    const overTheMiddle = new DOMRect(300, 71, 120, 28);

    expect(placed({ obstacles: [overTheMiddle] })).toEqual({ left: 424, top: 89 });
    expect(placed({ obstacles: [overTheMiddle], target: new DOMRect(250, 100, 190, 300) })).toEqual(
      { left: 274, top: 89 }
    );
  });

  it("is the middle of the left or the right edge for a row that lies beside its rows", () => {
    expect(placed({ edge: "left" })).toEqual({ left: 29, top: 239 });
    expect(placed({ edge: "right" })).toEqual({ left: 629, top: 239 });
  });

  it("moves along a side edge, below what lies over its middle, or above it", () => {
    const overTheMiddle = new DOMRect(20, 230, 40, 40);

    expect(placed({ edge: "left", obstacles: [overTheMiddle] })).toEqual({ left: 29, top: 274 });
    expect(placed({ edge: "left", obstacles: [new DOMRect(20, 230, 40, 170)] })).toEqual({
      left: 29,
      top: 204,
    });
  });

  it("is nowhere for a side edge outside the window, and stays in the window on its edge", () => {
    expect(placed({ edge: "right", target: new DOMRect(600, 100, 600, 300) })).toBeNull();
    expect(placed({ edge: "left", target: new DOMRect(0, 100, 600, 300) })?.left).toBe(0);
  });

  it("is nowhere on an edge a sticky header covers from side to side", () => {
    const header = new DOMRect(0, 0, 1000, 90);

    expect(placed({ obstacles: [header], target: new DOMRect(40, 60, 600, 300) })).toBeNull();
    expect(placed({ obstacles: [header], target: new DOMRect(40, 120, 600, 300) })).toEqual({
      left: 329,
      top: 109,
    });
  });

  it("goes beside a corner of a short row, on the line of the edge, when the badge and the toolbar cover the whole edge", () => {
    const row = new DOMRect(500, 24, 118, 50);
    const badge = new DOMRect(463, 22, 158, 24);
    const toolbar = new DOMRect(499, 75, 217, 28);
    const obstacles = [badge, toolbar];

    expect(placed({ obstacles, target: row })).toEqual({ left: 622, top: 13 });
    expect(placed({ edge: "bottom", obstacles, target: row })).toEqual({ left: 474, top: 63 });
  });

  it("is nowhere when the edge has no free place for it", () => {
    expect(placed({ obstacles: [new DOMRect(0, 71, 1000, 28)] })).toBeNull();
    expect(placed({ target: new DOMRect(40, 100, 10, 300) })).toBeNull();
  });
});

describe("the toolbar of a row", () => {
  let section: HTMLElement;
  let toolbar: RowToolbar;
  let actions: { [Name in keyof RowToolbarActions]: Mock };

  beforeEach(() => {
    document.body.innerHTML = "";
    section = document.createElement("section");
    document.body.append(section);
    vi.stubGlobal("innerHeight", 800);
    actions = {
      add: vi.fn(),
      duplicate: vi.fn(),
      setVisibility: vi.fn(),
      leave: vi.fn(),
      move: vi.fn(),
      remove: vi.fn(),
      selectParent: vi.fn(),
    };
    toolbar = createRowToolbar(
      measuredPage({ boxes: [[section, new DOMRect(40, 100, 600, 300)]] })
    );
    toolbar.listen(actions);
  });

  afterEach(() => {
    toolbar.dispose();
    vi.unstubAllGlobals();
  });

  it("is hidden until a row is shown", () => {
    expect(toolbarElement().style.display).toBe("none");
    expect(frameElement().style.display).toBe("none");
  });

  it("frames the row and shows its buttons", () => {
    toolbar.show(section, EVERY_ACTION);

    expect(toolbarElement().style.display).toBe("inline-flex");
    expect(frameElement().style.display).toBe("block");
    expect(frameElement().style.width).toBe("602px");
  });

  it("names the document of the row after its buttons, so the buttons sit at the row, and no document for a row of the page itself or an empty field", () => {
    const owner = () =>
      shadowOfTheLayer().querySelector<HTMLElement>(`[${DATA_VE_ROW_OWNER_ATTR}]`) as HTMLElement;

    toolbar.show(section, { ...EVERY_ACTION, owner: "Header" });
    expect(owner().hidden).toBe(false);
    expect(owner().textContent).toBe("Header");
    expect(owner().compareDocumentPosition(button(ROW_ACTIONS.up))).toBe(
      Node.DOCUMENT_POSITION_PRECEDING
    );

    toolbar.show(section, EVERY_ACTION);
    expect(owner().hidden).toBe(true);

    toolbar.show(section, { ...EVERY_ACTION, owner: "Header" });
    toolbar.showEmpty(section, false);
    expect(owner().hidden).toBe(true);
  });

  describe("with a row that can be hidden", () => {
    const visibility = () => button(ROW_ACTIONS.visibility);

    it("has no button for it for a row without the field", () => {
      toolbar.show(section, EVERY_ACTION);

      expect(visibility().hidden).toBe(true);
    });

    it("offers Hide for a row that is shown and hides it on a press", () => {
      toolbar.show(section, { ...EVERY_ACTION, visibility: "hide" });

      expect(visibility().hidden).toBe(false);
      expect(visibility().getAttribute("aria-label")).toBe(HIDE_LABEL);
      expect(visibility().title).toBe(HIDE_LABEL);

      visibility().click();

      expect(actions.setVisibility).toHaveBeenCalledWith(true);
    });

    it("offers Show for a row that is hidden, with another icon, and shows it on a press", () => {
      toolbar.show(section, { ...EVERY_ACTION, visibility: "hide" });
      const hideIcon = visibility().innerHTML;

      toolbar.show(section, { ...EVERY_ACTION, isHidden: true, visibility: "show" });

      expect(visibility().getAttribute("aria-label")).toBe(SHOW_LABEL);
      expect(visibility().innerHTML).not.toBe(hideIcon);

      visibility().click();

      expect(actions.setVisibility).toHaveBeenCalledWith(false);
    });

    it("frames a hidden row in a look of its own, and a shown one or an empty field as ever", () => {
      toolbar.show(section, { ...EVERY_ACTION, isHidden: true, visibility: "show" });
      expect(frameElement().hasAttribute(DATA_VE_ROW_HIDDEN_FRAME_ATTR)).toBe(true);

      toolbar.show(section, { ...EVERY_ACTION, visibility: "hide" });
      expect(frameElement().hasAttribute(DATA_VE_ROW_HIDDEN_FRAME_ATTR)).toBe(false);

      toolbar.show(section, { ...EVERY_ACTION, isHidden: true, visibility: "show" });
      toolbar.showEmpty(section, false);
      expect(frameElement().hasAttribute(DATA_VE_ROW_HIDDEN_FRAME_ATTR)).toBe(false);
      expect(visibility().hidden).toBe(true);
    });

    it("is reached with the arrow keys between Duplicate and Delete", () => {
      toolbar.show(section, { ...EVERY_ACTION, visibility: "hide" });
      button(ROW_ACTIONS.duplicate).focus();

      button(ROW_ACTIONS.duplicate).dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "ArrowRight" })
      );

      expect((visibility().getRootNode() as ShadowRoot).activeElement).toBe(visibility());
    });
  });

  it("is hidden again with its frame", () => {
    toolbar.show(section, EVERY_ACTION);

    toolbar.hide();

    expect(toolbarElement().style.display).toBe("none");
    expect(frameElement().style.display).toBe("none");
  });

  it("names every button for a screen reader", () => {
    toolbar.show(section, { ...EVERY_ACTION, hasParent: true });

    expect(toolbarElement().getAttribute("aria-label")).toBe("Row actions");
    expect(
      [ROW_ACTIONS.parent, ROW_ACTIONS.up, ROW_ACTIONS.down, ROW_ACTIONS.duplicate].map((action) =>
        button(action).getAttribute("aria-label")
      )
    ).toEqual(["Select the parent row", "Move up", "Move down", "Duplicate"]);
    expect(button(ROW_ACTIONS.remove).getAttribute("aria-label")).toBe("Delete");
  });

  it("disables the buttons of what the row cannot do", () => {
    toolbar.show(section, { ...EVERY_ACTION, duplicate: false, up: false });

    expect(button(ROW_ACTIONS.up).disabled).toBe(true);
    expect(button(ROW_ACTIONS.duplicate).disabled).toBe(true);
    expect(button(ROW_ACTIONS.down).disabled).toBe(false);
    expect(button(ROW_ACTIONS.remove).disabled).toBe(false);
  });

  it("offers the parent row only to a row that has one", () => {
    toolbar.show(section, EVERY_ACTION);
    expect(button(ROW_ACTIONS.parent).hidden).toBe(true);

    toolbar.show(section, { ...EVERY_ACTION, hasParent: true });
    expect(button(ROW_ACTIONS.parent).hidden).toBe(false);

    button(ROW_ACTIONS.parent).click();
    expect(actions.selectParent).toHaveBeenCalledOnce();
  });

  it("moves and duplicates at once", () => {
    toolbar.show(section, EVERY_ACTION);

    button(ROW_ACTIONS.up).click();
    button(ROW_ACTIONS.down).click();
    button(ROW_ACTIONS.duplicate).click();

    expect(actions.move.mock.calls).toEqual([[-1], [1]]);
    expect(actions.duplicate).toHaveBeenCalledOnce();
  });

  it("asks before it deletes, with the focus on No", () => {
    toolbar.show(section, EVERY_ACTION);

    button(ROW_ACTIONS.remove).click();

    expect(actions.remove).not.toHaveBeenCalled();
    expect(rowActionsGroup().hidden).toBe(true);
    expect(confirmationGroup().hidden).toBe(false);
    expect(confirmationGroup().textContent).toContain("Delete?");
    expect(shadowOfTheLayer().activeElement).toBe(button(ROW_ACTIONS.keepRow));
  });

  it("deletes on Yes and shows the buttons of the row again", () => {
    toolbar.show(section, EVERY_ACTION);
    button(ROW_ACTIONS.remove).click();

    button(ROW_ACTIONS.confirmRemoval).click();

    expect(actions.remove).toHaveBeenCalledOnce();
    expect(confirmationGroup().hidden).toBe(true);
    expect(rowActionsGroup().hidden).toBe(false);
  });

  it("keeps the row on No and hands the focus back to Delete", () => {
    toolbar.show(section, EVERY_ACTION);
    button(ROW_ACTIONS.remove).click();

    button(ROW_ACTIONS.keepRow).click();

    expect(actions.remove).not.toHaveBeenCalled();
    expect(confirmationGroup().hidden).toBe(true);
    expect(shadowOfTheLayer().activeElement).toBe(button(ROW_ACTIONS.remove));
  });

  it("keeps the row on Escape while it asks, and leaves the toolbar on Escape otherwise", () => {
    toolbar.show(section, EVERY_ACTION);
    button(ROW_ACTIONS.remove).click();

    press("Escape");
    expect(confirmationGroup().hidden).toBe(true);
    expect(actions.leave).not.toHaveBeenCalled();

    press("Escape");
    expect(actions.leave).toHaveBeenCalledOnce();
    expect(actions.remove).not.toHaveBeenCalled();
  });

  it("forgets the question when another row is shown", () => {
    const other = document.createElement("section");
    document.body.append(other);
    toolbar.show(section, EVERY_ACTION);
    button(ROW_ACTIONS.remove).click();

    toolbar.show(other, EVERY_ACTION);

    expect(confirmationGroup().hidden).toBe(true);
  });

  it("takes the focus on its first button that can act", () => {
    toolbar.show(section, { ...EVERY_ACTION, up: false });

    toolbar.focus();

    expect(shadowOfTheLayer().activeElement).toBe(button(ROW_ACTIONS.down));
    expect(toolbar.holdsFocus()).toBe(true);
  });

  it("moves the focus between its buttons with the arrow keys, past the disabled ones", () => {
    toolbar.show(section, { ...EVERY_ACTION, duplicate: false });
    toolbar.focus();

    press("ArrowRight");
    expect(shadowOfTheLayer().activeElement).toBe(button(ROW_ACTIONS.down));

    press("ArrowRight");
    expect(shadowOfTheLayer().activeElement).toBe(button(ROW_ACTIONS.remove));

    press("ArrowLeft");
    expect(shadowOfTheLayer().activeElement).toBe(button(ROW_ACTIONS.down));
  });

  it("reaches the buttons on the edges of the frame with the arrow keys, after the last of its own", () => {
    toolbar.show(section, EVERY_ACTION);
    button(ROW_ACTIONS.remove).focus();

    press("ArrowRight");
    expect(shadowOfTheLayer().activeElement).toBe(button(ROW_ACTIONS.addBefore));

    press("ArrowRight");
    expect(shadowOfTheLayer().activeElement).toBe(button(ROW_ACTIONS.addAfter));

    press("ArrowRight");
    expect(shadowOfTheLayer().activeElement).toBe(button(ROW_ACTIONS.up));
  });

  it("keeps the focus in the toolbar when the focused button can no longer act", () => {
    toolbar.show(section, EVERY_ACTION);
    button(ROW_ACTIONS.up).focus();

    toolbar.show(section, { ...EVERY_ACTION, up: false });

    expect(shadowOfTheLayer().activeElement).toBe(button(ROW_ACTIONS.down));
  });

  it("is hidden for a row scrolled out of the window", () => {
    const below = document.createElement("section");
    document.body.append(below);
    toolbar.dispose();
    toolbar = createRowToolbar(measuredPage({ boxes: [[below, new DOMRect(0, 900, 600, 300)]] }));

    toolbar.show(below, EVERY_ACTION);

    expect(toolbarElement().style.display).toBe("none");
  });

  describe("is placed", () => {
    const transformOf = () => toolbarElement().style.transform;

    const drawnToolbar = (boxes: [Element, DOMRect][]) => {
      toolbar.dispose();
      const page = measuredPage({ boxes });
      toolbar = createRowToolbar(page);
      page.draw(toolbarElement(), new DOMRect(0, 0, 120, 28));
      return page;
    };

    const badgeOver = (label: DOMRect | null, action: DOMRect | null = null) => {
      const badgeLayer = document.createElement("div");
      badgeLayer.setAttribute("data-ve-layer", "badge");
      badgeLayer.style.visibility = "visible";
      const labelElement = document.createElement("a");
      labelElement.className = LABEL_CLASS;
      labelElement.style.display = label ? "inline-flex" : "none";
      const actionElement = document.createElement("button");
      actionElement.setAttribute(DATA_VE_ACTION_ATTR, "");
      actionElement.style.display = action ? "inline-flex" : "none";
      badgeLayer.append(labelElement, actionElement);
      document.body.append(badgeLayer);
      return { actionElement, badgeLayer, labelElement };
    };

    it("as a tab above the left corner of the frame, outside the row", () => {
      drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);

      toolbar.show(section, EVERY_ACTION);

      expect(transformOf()).toBe("translate(39px, 71px)");
    });

    it("inside the top of the row when there is no room above it in the window", () => {
      drawnToolbar([[section, new DOMRect(40, 10, 600, 300)]]);

      toolbar.show(section, EVERY_ACTION);

      expect(transformOf()).toBe("translate(39px, 9px)");
    });

    it("at the top of the window for a row scrolled past its top", () => {
      drawnToolbar([[section, new DOMRect(0, -500, 600, 2000)]]);

      toolbar.show(section, EVERY_ACTION);

      expect(transformOf()).toBe("translate(0px, 0px)");
    });

    it("beside the Edit badge of a field instead of under it", () => {
      const { labelElement } = badgeOver(new DOMRect(100, 72, 60, 24));
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(labelElement, new DOMRect(100, 72, 60, 24));

      toolbar.show(section, EVERY_ACTION);

      expect(transformOf()).toBe("translate(164px, 71px)");
    });

    it("beside the Replace image button as well", () => {
      const { actionElement } = badgeOver(null, new DOMRect(48, 80, 110, 24));
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(actionElement, new DOMRect(48, 80, 110, 24));

      toolbar.show(section, EVERY_ACTION);

      expect(transformOf()).toBe("translate(162px, 71px)");
    });

    it("at its corner while the badge is hidden", () => {
      const { badgeLayer, labelElement } = badgeOver(new DOMRect(100, 72, 60, 24));
      badgeLayer.style.visibility = "hidden";
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(labelElement, new DOMRect(100, 72, 60, 24));

      toolbar.show(section, EVERY_ACTION);

      expect(transformOf()).toBe("translate(39px, 71px)");
    });

    it("again when the badge shows up over it", async () => {
      const { badgeLayer, labelElement } = badgeOver(new DOMRect(100, 72, 60, 24));
      badgeLayer.style.visibility = "hidden";
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(labelElement, new DOMRect(100, 72, 60, 24));
      toolbar.show(section, EVERY_ACTION);

      badgeLayer.style.visibility = "visible";
      await new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });

      expect(transformOf()).toBe("translate(164px, 71px)");
    });

    it("with a button on the top and the bottom edge of the frame that adds a row there", () => {
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(button(ROW_ACTIONS.addBefore), new DOMRect(0, 0, 22, 22));
      page.draw(button(ROW_ACTIONS.addAfter), new DOMRect(0, 0, 22, 22));
      toolbar.listen(actions);

      toolbar.show(section, EVERY_ACTION);

      expect(button(ROW_ACTIONS.addBefore).style.transform).toBe("translate(329px, 89px)");
      expect(button(ROW_ACTIONS.addAfter).style.transform).toBe("translate(329px, 389px)");
      expect(button(ROW_ACTIONS.addBefore).getAttribute("aria-label")).toBe("Add before");
      expect(button(ROW_ACTIONS.addAfter).getAttribute("aria-label")).toBe("Add after");

      button(ROW_ACTIONS.addBefore).click();
      button(ROW_ACTIONS.addAfter).click();

      expect(actions.add.mock.calls).toEqual([["before"], ["after"]]);
    });

    it("without those buttons for a row whose field takes no new row", () => {
      drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);

      toolbar.show(section, { ...EVERY_ACTION, add: false });

      expect(button(ROW_ACTIONS.addBefore).style.display).toBe("none");
      expect(button(ROW_ACTIONS.addAfter).style.display).toBe("none");
    });

    it("with the button of an edge beside the badge of a field, never under it", () => {
      const { labelElement } = badgeOver(new DOMRect(110, 78, 60, 24));
      const page = drawnToolbar([[section, new DOMRect(40, 100, 200, 300)]]);
      page.draw(labelElement, new DOMRect(110, 78, 60, 24));
      page.draw(toolbarElement(), new DOMRect(0, 0, 40, 28));
      page.draw(button(ROW_ACTIONS.addBefore), new DOMRect(0, 0, 22, 22));

      toolbar.show(section, EVERY_ACTION);

      expect(button(ROW_ACTIONS.addBefore).style.transform).toBe("translate(174px, 89px)");
    });

    it("with the button of an edge that has no free place beside the toolbar and the badge beside the corner of the row, as a short row in a header gets", () => {
      const { labelElement } = badgeOver(new DOMRect(60, 78, 60, 24));
      const page = drawnToolbar([[section, new DOMRect(40, 100, 100, 300)]]);
      page.draw(labelElement, new DOMRect(60, 78, 60, 24));
      page.draw(toolbarElement(), new DOMRect(0, 0, 40, 28));
      page.draw(button(ROW_ACTIONS.addBefore), new DOMRect(0, 0, 22, 22));

      toolbar.show(section, EVERY_ACTION);

      expect(button(ROW_ACTIONS.addBefore).style.display).toBe("inline-flex");
      expect(button(ROW_ACTIONS.addBefore).style.transform).toBe("translate(14px, 89px)");
    });

    it("without the button of an edge that lies under a sticky header, as the toolbar hangs inside the frame there", () => {
      const header = document.createElement("header");
      document.body.append(header);
      toolbar.dispose();
      const page = measuredPage({
        boxes: [
          [section, new DOMRect(40, 60, 600, 300)],
          [header, new DOMRect(0, 0, 1000, 90)],
        ],
        covers: [header],
      });
      toolbar = createRowToolbar(page);
      page.draw(toolbarElement(), new DOMRect(0, 0, 120, 28));
      page.draw(button(ROW_ACTIONS.addBefore), new DOMRect(0, 0, 22, 22));
      page.draw(button(ROW_ACTIONS.addAfter), new DOMRect(0, 0, 22, 22));

      toolbar.show(section, EVERY_ACTION);

      expect(toolbarElement().style.transform).toBe("translate(39px, 90px)");
      expect(button(ROW_ACTIONS.addBefore).style.display).toBe("none");
      expect(button(ROW_ACTIONS.addAfter).style.display).toBe("inline-flex");
    });

    it("with the buttons on the left and the right edge for a row beside its rows, the other way round from right to left", () => {
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(button(ROW_ACTIONS.addBefore), new DOMRect(0, 0, 22, 22));
      page.draw(button(ROW_ACTIONS.addAfter), new DOMRect(0, 0, 22, 22));

      toolbar.show(section, { ...EVERY_ACTION, isBesideItsRows: true });

      expect(button(ROW_ACTIONS.addBefore).style.transform).toBe("translate(29px, 239px)");
      expect(button(ROW_ACTIONS.addAfter).style.transform).toBe("translate(629px, 239px)");

      toolbar.dispose();
      const rightToLeft = measuredPage({
        boxes: [[section, new DOMRect(40, 100, 600, 300)]],
        styles: [[section, { direction: "rtl" } as never]],
      });
      toolbar = createRowToolbar(rightToLeft);
      rightToLeft.draw(button(ROW_ACTIONS.addBefore), new DOMRect(0, 0, 22, 22));
      rightToLeft.draw(button(ROW_ACTIONS.addAfter), new DOMRect(0, 0, 22, 22));

      toolbar.show(section, { ...EVERY_ACTION, isBesideItsRows: true });

      expect(button(ROW_ACTIONS.addBefore).style.transform).toBe("translate(629px, 239px)");
      expect(button(ROW_ACTIONS.addAfter).style.transform).toBe("translate(29px, 239px)");
    });

    it("below a short row no wider than the toolbar and the badge of its field together, where the buttons stay at the row", () => {
      const { labelElement } = badgeOver(new DOMRect(132, 72, 51, 24));
      const page = drawnToolbar([[section, new DOMRect(44, 100, 138, 56)]]);
      page.draw(labelElement, new DOMRect(132, 72, 51, 24));
      page.draw(toolbarElement(), new DOMRect(0, 0, 132, 28));
      Object.defineProperty(document.documentElement, "clientWidth", {
        configurable: true,
        value: 400,
      });

      toolbar.show(section, EVERY_ACTION);

      const placed = toolbarElement().style.transform;
      Reflect.deleteProperty(document.documentElement, "clientWidth");
      expect(placed).toBe("translate(43px, 157px)");
    });

    it("beside the badge of whichever overlay of the page shows one", () => {
      const hidden = badgeOver(new DOMRect(0, 0, 60, 24));
      hidden.badgeLayer.style.visibility = "hidden";
      const { labelElement } = badgeOver(new DOMRect(100, 72, 60, 24));
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(labelElement, new DOMRect(100, 72, 60, 24));

      toolbar.show(section, EVERY_ACTION);

      expect(toolbarElement().style.transform).toBe("translate(164px, 71px)");
    });

    it("without the button of an edge the window does not show", () => {
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 2000)]]);
      page.draw(button(ROW_ACTIONS.addBefore), new DOMRect(0, 0, 22, 22));
      page.draw(button(ROW_ACTIONS.addAfter), new DOMRect(0, 0, 22, 22));

      toolbar.show(section, EVERY_ACTION);

      expect(button(ROW_ACTIONS.addBefore).style.display).toBe("inline-flex");
      expect(button(ROW_ACTIONS.addAfter).style.display).toBe("none");
    });

    it("telling what it takes of the page, the buttons on the edges included", () => {
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(button(ROW_ACTIONS.addBefore), new DOMRect(0, 0, 22, 22));
      page.draw(button(ROW_ACTIONS.addAfter), new DOMRect(0, 0, 22, 22));

      toolbar.show(section, EVERY_ACTION);

      expect(toolbar.taken().map(({ left, top }) => [left, top])).toEqual([
        [39, 71],
        [329, 89],
        [329, 389],
      ]);
    });

    it("as one button in the middle of an empty field, without the toolbar", () => {
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(button(ROW_ACTIONS.addBefore), new DOMRect(0, 0, 22, 22));
      toolbar.listen(actions);

      toolbar.showEmpty(section, false);

      expect(toolbarElement().style.display).toBe("none");
      expect(frameElement().style.display).toBe("block");
      expect(button(ROW_ACTIONS.addBefore).style.transform).toBe("translate(329px, 239px)");
      expect(button(ROW_ACTIONS.addBefore).getAttribute("aria-label")).toBe("Add a row");
      expect(button(ROW_ACTIONS.addAfter).style.display).toBe("none");

      toolbar.focus();
      expect(shadowOfTheLayer().activeElement).toBe(button(ROW_ACTIONS.addBefore));

      button(ROW_ACTIONS.addBefore).click();
      expect(actions.add).toHaveBeenCalledWith("before");
    });

    it("with the button of the parent row alone in its toolbar for an empty field inside a row", () => {
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(button(ROW_ACTIONS.addBefore), new DOMRect(0, 0, 22, 22));
      toolbar.listen(actions);

      toolbar.showEmpty(section, true);

      expect(toolbarElement().style.display).toBe("inline-flex");
      expect(button(ROW_ACTIONS.parent).hidden).toBe(false);
      expect(
        [ROW_ACTIONS.up, ROW_ACTIONS.down, ROW_ACTIONS.duplicate, ROW_ACTIONS.remove].map(
          (action) => button(action).hidden
        )
      ).toEqual([true, true, true, true]);

      toolbar.show(section, EVERY_ACTION);
      expect(button(ROW_ACTIONS.up).hidden).toBe(false);
      expect(button(ROW_ACTIONS.remove).hidden).toBe(false);
    });

    it("where it is when the badge it kept clear of goes away, so the pointer on its way to a button finds that button", async () => {
      const { badgeLayer, labelElement } = badgeOver(new DOMRect(100, 72, 60, 24));
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(labelElement, new DOMRect(100, 72, 60, 24));
      toolbar.show(section, EVERY_ACTION);
      expect(transformOf()).toBe("translate(164px, 71px)");

      badgeLayer.style.visibility = "hidden";
      await new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });
      expect(transformOf()).toBe("translate(164px, 71px)");

      toolbar.show(section, EVERY_ACTION);
      expect(transformOf()).toBe("translate(164px, 71px)");
    });

    it("at its corner again for another row, and after the window was scrolled", async () => {
      const { badgeLayer, labelElement } = badgeOver(new DOMRect(100, 72, 60, 24));
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(labelElement, new DOMRect(100, 72, 60, 24));
      toolbar.show(section, EVERY_ACTION);
      badgeLayer.style.visibility = "hidden";

      window.dispatchEvent(new Event("scroll"));
      await new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });

      expect(transformOf()).toBe("translate(39px, 71px)");
    });

    it("clear of the status of an operation, which stays where it is, so no button of the toolbar lies under its Undo", () => {
      const status = document.createElement("div");
      status.setAttribute("data-ve-layer", "status");
      document.body.append(status);
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(status, new DOMRect(60, 70, 140, 30));

      toolbar.show(section, EVERY_ACTION);
      const placed = toolbar.rect() as DOMRect;
      status.remove();

      const liesOverTheStatus =
        placed.left < 200 && placed.right > 60 && placed.top < 100 && placed.bottom > 70;
      expect(liesOverTheStatus).toBe(false);
    });

    it("beside the toggle of visual editing instead of over it", () => {
      const toggle = document.createElement("div");
      toggle.setAttribute("data-ve-toggle", "");
      document.body.append(toggle);
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(toggle, new DOMRect(40, 70, 80, 28));

      toolbar.show(section, EVERY_ACTION);

      expect(transformOf()).not.toBe("translate(39px, 71px)");
      toggle.remove();
    });

    it("where it is while it is held still, though the page renders its row again as another element at another place", () => {
      const rendered = document.createElement("section");
      const page = drawnToolbar([
        [section, new DOMRect(40, 100, 600, 300)],
        [rendered, new DOMRect(40, 500, 600, 300)],
      ]);
      page.draw(rendered, new DOMRect(40, 500, 600, 300));
      document.body.append(rendered);
      toolbar.show(section, EVERY_ACTION);
      const placed = transformOf();

      toolbar.holdStill(true);
      toolbar.show(rendered, EVERY_ACTION);
      expect(transformOf()).toBe(placed);

      toolbar.holdStill(false);
      toolbar.show(rendered, EVERY_ACTION);
      expect(transformOf()).not.toBe(placed);
      rendered.remove();
    });

    it("where it is while its row stays the same, though the badge of another field of the row shows up beside it", async () => {
      const { badgeLayer, labelElement } = badgeOver(new DOMRect(100, 72, 60, 24));
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(labelElement, new DOMRect(100, 72, 60, 24));
      toolbar.show(section, EVERY_ACTION);
      expect(transformOf()).toBe("translate(164px, 71px)");

      page.draw(labelElement, new DOMRect(500, 72, 60, 24));
      badgeLayer.style.left = "1px";
      await new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });

      expect(transformOf()).toBe("translate(164px, 71px)");
    });

    it("telling where it lies, and nowhere while it is hidden", () => {
      drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      toolbar.show(section, EVERY_ACTION);

      expect(toolbar.rect()).toMatchObject({ left: 39, top: 71 });

      toolbar.hide();
      expect(toolbar.rect()).toBeNull();
    });

    it("where it is while the pointer is off its row, though the badge of another row shows up meanwhile", async () => {
      const { badgeLayer, labelElement } = badgeOver(new DOMRect(60, 72, 60, 24));
      badgeLayer.style.visibility = "hidden";
      const page = drawnToolbar([[section, new DOMRect(40, 100, 600, 300)]]);
      page.draw(labelElement, new DOMRect(60, 72, 60, 24));
      toolbar.show(section, EVERY_ACTION);
      const placed = transformOf();

      toolbar.followTheBadge(false);
      badgeLayer.style.visibility = "visible";
      toolbar.placeAgain();
      await new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });

      expect(transformOf()).toBe(placed);

      toolbar.followTheBadge(true);
      toolbar.placeAgain();
      await new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });
      expect(transformOf()).not.toBe(placed);
    });
  });

  it("takes its layer off the page when it is disposed", () => {
    toolbar.dispose();

    expect(document.querySelector(`[data-ve-layer="${ROWS_LAYER}"]`)).toBeNull();
    toolbar = createRowToolbar();
  });
});
