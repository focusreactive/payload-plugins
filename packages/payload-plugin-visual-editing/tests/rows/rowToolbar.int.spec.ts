import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RowToolbar, RowToolbarActions } from "../../src/client/rows/rowToolbar";
import type { VeRowOptions } from "../../src/shared/protocol";

import { availabilityOf, NO_ROW_ACTIONS } from "../../src/client/rows/rowAvailability";
import {
  createRowToolbar,
  DATA_VE_ROW_ACTION_ATTR,
  DATA_VE_ROW_FRAME_ATTR,
  ROW_ACTIONS,
  ROWS_LAYER,
} from "../../src/client/rows/rowToolbar";

import { measuredPage } from "../support/measuredPage";

const EVERY_ACTION = { down: true, duplicate: true, hasParent: false, remove: true, up: true };

const OPTIONS: VeRowOptions = {
  canUpdate: true,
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
      down: false,
      duplicate: true,
      remove: true,
      up: false,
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

describe("the toolbar of a row", () => {
  let section: HTMLElement;
  let toolbar: RowToolbar;
  let actions: { [Name in keyof RowToolbarActions]: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    document.body.innerHTML = "";
    section = document.createElement("section");
    document.body.append(section);
    vi.stubGlobal("innerHeight", 800);
    actions = {
      duplicate: vi.fn(),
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

  it("stays in the window for a row scrolled past its top", () => {
    const tall = document.createElement("section");
    document.body.append(tall);
    toolbar.dispose();
    toolbar = createRowToolbar(measuredPage({ boxes: [[tall, new DOMRect(0, -500, 600, 2000)]] }));

    toolbar.show(tall, EVERY_ACTION);

    expect(toolbarElement().style.transform).toContain(", 8px)");
  });

  it("takes its layer off the page when it is disposed", () => {
    toolbar.dispose();

    expect(document.querySelector(`[data-ve-layer="${ROWS_LAYER}"]`)).toBeNull();
    toolbar = createRowToolbar();
  });
});
