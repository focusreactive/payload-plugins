import type { Mock } from "vitest";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BlockPicker, PickerSource } from "../../src/client/rows/blockPicker";

import {
  BLOCK_PICKER_LAYER,
  createBlockPicker,
  DATA_VE_BLOCK_PICKER_ATTR,
  FOUND_LABEL,
  NOTHING_FOUND,
  OPENED_JUST_NOW_MS,
} from "../../src/client/rows/blockPicker";

const BLOCKS: PickerSource = {
  id: "blocks",
  items: [
    {
      id: "hero",
      imageAltText: "A hero",
      imageURL: "https://cms.example.com/hero.png",
      label: "Hero",
    },
    { id: "cardsGrid", keywords: ["cardsGrid"], label: "Cards" },
    { id: "cta", keywords: ["cta"], label: "Call to action" },
  ],
  label: "Blocks",
};

const PRESETS: PickerSource = {
  id: "presets",
  items: [{ id: "p-1", label: "Launch hero" }],
  label: "Presets",
};

const GROUPED_PRESETS: PickerSource = {
  id: "presets",
  items: [
    { group: "Hero", id: "p-1", label: "Launch hero" },
    { group: "Hero", id: "p-2", label: "Sale hero" },
    { group: "Hero", id: "p-3", label: "Plain hero" },
    { group: "Cards", id: "p-4", label: "Three features" },
    { group: "Cards", id: "p-5", label: "Team" },
  ],
  label: "Presets",
};

const host = () => document.querySelector<HTMLElement>(`[${DATA_VE_BLOCK_PICKER_ATTR}]`);

const shadow = () => host()?.shadowRoot as ShadowRoot;

const headings = (className: string) =>
  [...shadow().querySelectorAll(`.grid h3.${className}`)].map((heading) => heading.textContent);

const cards = () => [...shadow().querySelectorAll<HTMLButtonElement>(".grid button")];

const labels = () => cards().map((card) => card.querySelector("span")?.textContent);

const search = () => shadow().querySelector("input") as HTMLInputElement;

const tabs = () => [...shadow().querySelectorAll<HTMLButtonElement>('[role="tab"]')];

const type = (text: string) => {
  search().value = text;
  search().dispatchEvent(new Event("input", { bubbles: true }));
};

const press = (key: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key, ...init });
  document.dispatchEvent(event);
  return event;
};

describe("the picker of a block for a new row", () => {
  let picker: BlockPicker;
  let onPick: Mock;
  let opener: HTMLButtonElement;

  beforeEach(() => {
    document.body.innerHTML = "";
    opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    picker = createBlockPicker(document);
    onPick = vi.fn();
  });

  afterEach(() => {
    picker.remove();
  });

  it("is not on the page until it is opened", () => {
    expect(host()).toBeNull();
    expect(picker.isOpen()).toBe(false);
  });

  it("opens as a dialog in the top layer, a popover it shows itself", () => {
    const showPopover = vi.fn();
    HTMLElement.prototype.showPopover = showPopover;

    picker.open([BLOCKS], onPick);

    expect(picker.isOpen()).toBe(true);
    expect(host()?.getAttribute("popover")).toBe("manual");
    expect(host()?.getAttribute("data-ve-layer")).toBe(BLOCK_PICKER_LAYER);
    expect(showPopover).toHaveBeenCalledOnce();
    expect(shadow().querySelector('[role="dialog"]')?.getAttribute("aria-modal")).toBe("true");
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
  });

  it("opens in a browser without popovers as well", () => {
    picker.open([BLOCKS], onPick);

    expect(cards()).toHaveLength(3);
  });

  it("lists every block with its name, and its picture when it has one", () => {
    picker.open([BLOCKS], onPick);

    expect(labels()).toEqual(["Hero", "Cards", "Call to action"]);
    const picture = cards()[0]?.querySelector("img");
    expect(picture?.getAttribute("src")).toBe("https://cms.example.com/hero.png");
    expect(picture?.alt).toBe("A hero");
  });

  it("shows a block without a picture with the default image of a block, as the admin does", () => {
    picker.open([BLOCKS], onPick);

    expect(cards()[1]?.querySelector("img")).toBeNull();
    expect(cards()[1]?.querySelector(".plain svg")?.getAttribute("viewBox")).toBe("0 0 231 151");
  });

  it("never reads the name of a block as markup", () => {
    picker.open(
      [{ ...BLOCKS, items: [{ id: "x", label: "<img src=x onerror=alert(1)>" }] }],
      onPick
    );

    expect(cards()[0]?.querySelector("img")).toBeNull();
    expect(labels()).toEqual(["<img src=x onerror=alert(1)>"]);
  });

  it("puts the focus into the search", () => {
    picker.open([BLOCKS], onPick);

    expect(shadow().activeElement).toBe(search());
  });

  it("searches by the name and by the slug of a block, whatever the case", () => {
    picker.open([BLOCKS], onPick);

    type("call");
    expect(labels()).toEqual(["Call to action"]);

    type("GRID");
    expect(labels()).toEqual(["Cards"]);

    type("");
    expect(labels()).toHaveLength(3);
  });

  it("does not search the id of an item, only its name, its group and the words given for it", () => {
    picker.open(
      [{ id: "presets", items: [{ id: "t-41", label: "Launch hero" }], label: "P" }],
      onPick
    );

    type("t-41");
    expect(cards()).toEqual([]);

    type("launch");
    expect(labels()).toEqual(["Launch hero"]);
  });

  it("says when the search finds nothing", () => {
    picker.open([BLOCKS], onPick);

    type("carousel");

    expect(cards()).toEqual([]);
    expect(shadow().querySelector('[role="status"]')?.textContent).toBe(NOTHING_FOUND);
  });

  it("says nothing was found right under the search, and grows only as tall as what it lists", () => {
    picker.open([BLOCKS], onPick);
    type("carousel");

    const status = shadow().querySelector('[role="status"]');
    const styles = shadow().querySelector("style")?.textContent ?? "";
    expect(status?.previousElementSibling?.getAttribute("role")).toBe("tablist");
    expect(status?.nextElementSibling?.classList.contains("grid")).toBe(true);
    expect(styles).toContain("max-height: min(760px");
    expect(styles).not.toMatch(/\n\s+height: min\(760px/u);
    expect(styles).toMatch(/\.grid:empty \{\s*display: none/u);
  });

  it("picks a block on a click on its card, closes and hands the focus back", () => {
    picker.open([BLOCKS], onPick);

    cards()[1]?.click();

    expect(onPick).toHaveBeenCalledWith({ item: BLOCKS.items[1], sourceId: "blocks" });
    expect(host()).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("hands the focus back to a control inside a shadow root, such as the button that opened it", () => {
    const shadowHost = document.createElement("div");
    const plus = document.createElement("button");
    shadowHost.attachShadow({ mode: "open" }).append(plus);
    document.body.append(shadowHost);
    plus.focus();
    picker.open([BLOCKS], onPick);

    press("Escape");

    expect(shadowHost.shadowRoot?.activeElement).toBe(plus);
  });

  it("shows a block as a plain card when its picture cannot be loaded", () => {
    picker.open([BLOCKS], onPick);

    cards()[0]?.querySelector("img")?.dispatchEvent(new Event("error"));

    expect(cards()[0]?.querySelector("img")).toBeNull();
    expect(cards()[0]?.querySelector(".plain svg")).not.toBeNull();
    expect(labels()[0]).toBe("Hero");
  });

  it("stays open for the second click of a double click on the button that opened it, which lands beside the dialog", () => {
    picker.open([BLOCKS], onPick);

    shadow()
      .querySelector<HTMLElement>(".backdrop")
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 }));

    expect(host()).not.toBeNull();
    expect(onPick).not.toHaveBeenCalled();
  });

  it("keeps the focus in its search after the second click of a double click, which took it away", () => {
    picker.open([BLOCKS], onPick);
    search().blur();

    shadow()
      .querySelector<HTMLElement>(".backdrop")
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 }));

    expect(shadow().activeElement).toBe(search());
  });

  it("keeps the focus where it is on a press beside its controls, as the second click of a double click that lands on the dialog", () => {
    picker.open([BLOCKS], onPick);
    const beside = new MouseEvent("mousedown", { bubbles: true, cancelable: true, composed: true });
    const onACard = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
      composed: true,
    });

    shadow().querySelector(".grid")?.dispatchEvent(beside);
    cards()[0]?.dispatchEvent(onACard);

    expect(beside.defaultPrevented).toBe(true);
    expect(onACard.defaultPrevented).toBe(false);
  });

  it("stays open for a second click that comes right after the one that opened it, though the browser counts it as a click of its own", () => {
    vi.useFakeTimers();
    picker.open([BLOCKS], onPick);
    const backdrop = shadow().querySelector<HTMLElement>(".backdrop");

    vi.advanceTimersByTime(OPENED_JUST_NOW_MS - 1);
    backdrop?.click();
    expect(host()).not.toBeNull();

    vi.advanceTimersByTime(1);
    backdrop?.click();
    expect(host()).toBeNull();
    vi.useRealTimers();
  });

  it("picks no card under the second click of a double click on the button that opened it", () => {
    vi.useFakeTimers();
    picker.open([BLOCKS], onPick);

    cards()[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 }));
    vi.advanceTimersByTime(OPENED_JUST_NOW_MS - 1);
    cards()[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    expect(onPick).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    cards()[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    expect(onPick).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("picks a card chosen with the keyboard right after it opened", () => {
    picker.open([BLOCKS], onPick);

    cards()[0]?.click();

    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it("tells once of each card the editor points at or reaches with the keyboard, before a pick", () => {
    const onConsider = vi.fn();
    picker.open([BLOCKS, PRESETS], onPick, onConsider);

    cards()[1]?.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
    cards()[1]
      ?.querySelector("span")
      ?.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
    cards()[2]?.focus();
    tabs()[1]?.click();
    cards()[0]?.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));

    expect(onConsider.mock.calls.map(([{ item, sourceId }]) => [sourceId, item.id])).toEqual([
      ["blocks", "cardsGrid"],
      ["blocks", "cta"],
      ["presets", "p-1"],
    ]);
    expect(onPick).not.toHaveBeenCalled();
  });

  it("shows the top of the list of another tab", () => {
    picker.open([BLOCKS, PRESETS], onPick);
    const grid = shadow().querySelector<HTMLElement>(".grid") as HTMLElement;
    grid.scrollTop = 120;

    tabs()[1]?.click();

    expect(grid.scrollTop).toBe(0);
  });

  it("picks nothing on Cancel, on a click beside the dialog or on Escape", () => {
    picker.open([BLOCKS], onPick);
    shadow().querySelector<HTMLButtonElement>('[data-action="cancel"]')?.click();
    expect(host()).toBeNull();

    vi.useFakeTimers();
    picker.open([BLOCKS], onPick);
    vi.advanceTimersByTime(OPENED_JUST_NOW_MS);
    shadow().querySelector<HTMLElement>(".backdrop")?.click();
    vi.useRealTimers();
    expect(host()).toBeNull();

    picker.open([BLOCKS], onPick);
    const escape = press("Escape");
    expect(host()).toBeNull();
    expect(escape.defaultPrevented).toBe(true);
    expect(onPick).not.toHaveBeenCalled();
  });

  it("keeps the focus inside: Tab on the last control goes to the first, Shift+Tab on the first to the last", () => {
    picker.open([BLOCKS], onPick);
    const cancel = shadow().querySelector('[data-action="cancel"]') as HTMLButtonElement;

    cancel.focus();
    const forward = press("Tab");
    expect(forward.defaultPrevented).toBe(true);
    expect(shadow().activeElement).toBe(search());

    const back = press("Tab", { shiftKey: true });
    expect(back.defaultPrevented).toBe(true);
    expect(shadow().activeElement).toBe(cancel);
  });

  describe("with the arrow keys", () => {
    const inColumnsOf = (columns: number) => {
      for (const [position, card] of cards().entries()) {
        const top = Math.floor(position / columns) * 100;
        card.getBoundingClientRect = () => new DOMRect((position % columns) * 160, top, 150, 90);
      }
    };

    it("goes from the search down to the first card, and leaves left and right to the text of the search", () => {
      picker.open([BLOCKS], onPick);
      inColumnsOf(2);

      expect(press("ArrowRight").defaultPrevented).toBe(false);
      expect(shadow().activeElement).toBe(search());

      expect(press("ArrowDown").defaultPrevented).toBe(true);
      expect(shadow().activeElement).toBe(cards()[0]);
    });

    it("moves to the card beside, and to the card a row below or above", () => {
      picker.open([BLOCKS], onPick);
      inColumnsOf(2);
      cards()[0]?.focus();

      press("ArrowRight");
      expect(shadow().activeElement).toBe(cards()[1]);

      press("ArrowLeft");
      expect(shadow().activeElement).toBe(cards()[0]);

      press("ArrowDown");
      expect(shadow().activeElement).toBe(cards()[2]);

      press("ArrowUp");
      expect(shadow().activeElement).toBe(cards()[0]);
    });

    it("goes from a card of the first row up to the search", () => {
      picker.open([BLOCKS], onPick);
      inColumnsOf(2);
      cards()[1]?.focus();

      expect(press("ArrowUp").defaultPrevented).toBe(true);

      expect(shadow().activeElement).toBe(search());
    });

    it("stays on the card at the edge of the grid", () => {
      picker.open([BLOCKS], onPick);
      inColumnsOf(2);
      cards()[2]?.focus();

      press("ArrowDown");
      press("ArrowRight");

      expect(shadow().activeElement).toBe(cards()[2]);
    });

    it("picks the focused card as a click does, and keeps Tab for the controls", () => {
      picker.open([BLOCKS], onPick);
      inColumnsOf(3);
      cards()[1]?.focus();

      expect(press("Tab").defaultPrevented).toBe(false);
      cards()[1]?.click();

      expect(onPick).toHaveBeenCalledWith({ item: BLOCKS.items[1], sourceId: "blocks" });
    });
  });

  it("takes the focus back on any key when it fell out of the dialog", () => {
    picker.open([BLOCKS], onPick);
    opener.focus();
    (shadow().activeElement as HTMLElement | null)?.blur();

    press("a");

    expect(shadow().activeElement).toBe(search());
  });

  it("shows no tabs for one source", () => {
    picker.open([BLOCKS], onPick);

    expect(shadow().querySelector<HTMLElement>('[role="tablist"]')?.hidden).toBe(true);
  });

  it("shows a tab per source and lists the source of the selected tab", () => {
    picker.open([BLOCKS, PRESETS], onPick);

    expect(shadow().querySelector<HTMLElement>('[role="tablist"]')?.hidden).toBe(false);
    expect(tabs().map((tab) => [tab.textContent, tab.getAttribute("aria-selected")])).toEqual([
      ["Blocks", "true"],
      ["Presets", "false"],
    ]);

    tabs()[1]?.click();

    expect(labels()).toEqual(["Launch hero"]);
    expect(tabs()[1]?.getAttribute("aria-selected")).toBe("true");

    cards()[0]?.click();
    expect(onPick).toHaveBeenCalledWith({ item: PRESETS.items[0], sourceId: "presets" });
  });

  describe("with the items of a source in groups", () => {
    const inRowsOfGroups = () => {
      const places = [
        [0, 30],
        [160, 30],
        [0, 130],
        [0, 260],
        [160, 260],
      ] as const;
      for (const [position, card] of cards().entries()) {
        const [left, top] = places[position] ?? [0, 0];
        card.getBoundingClientRect = () => new DOMRect(left, top, 150, 90);
      }
    };

    const openOnThePresets = () => {
      picker.open([BLOCKS, GROUPED_PRESETS], onPick);
      tabs()[1]?.click();
    };

    it("heads every group with its name, in the order the source gives", () => {
      openOnThePresets();

      expect(headings("group")).toEqual(["Hero", "Cards"]);
      expect(
        [...shadow().querySelectorAll(".grid > *")].map((child) => child.tagName.toLowerCase())
      ).toEqual(["h3", "button", "button", "button", "h3", "button", "button"]);
    });

    it("puts the items without a group first, without a heading, and keeps each group together", () => {
      picker.open(
        [
          {
            id: "blocks",
            items: [
              { group: "Media", id: "video", label: "Video" },
              { id: "hero", label: "Hero" },
              { group: "Text", id: "quote", label: "Quote" },
              { group: "Media", id: "gallery", label: "Gallery" },
            ],
            label: "Blocks",
          },
        ],
        onPick
      );

      expect(headings("group")).toEqual(["Media", "Text"]);
      expect(labels()).toEqual(["Hero", "Video", "Gallery", "Quote"]);
    });

    it("heads nothing for a source without groups", () => {
      picker.open([BLOCKS, GROUPED_PRESETS], onPick);

      expect(headings("group")).toEqual([]);
    });

    it("finds an item by the name of its group, and drops the heading of a group nothing is found in", () => {
      picker.open([GROUPED_PRESETS], onPick);

      type("cards");

      expect(labels()).toEqual(["Three features", "Team"]);
      expect(headings("group")).toEqual(["Cards"]);
    });

    it("goes down and up from one group into the next, to the card nearest in the row", () => {
      openOnThePresets();
      inRowsOfGroups();
      cards()[1]?.focus();

      press("ArrowDown");
      expect(shadow().activeElement).toBe(cards()[2]);

      press("ArrowDown");
      expect(shadow().activeElement).toBe(cards()[3]);

      press("ArrowRight");
      expect(shadow().activeElement).toBe(cards()[4]);

      press("ArrowUp");
      expect(shadow().activeElement).toBe(cards()[2]);

      press("ArrowUp");
      expect(shadow().activeElement).toBe(cards()[0]);
    });

    it("goes left and right across the end of a group", () => {
      openOnThePresets();
      inRowsOfGroups();
      cards()[2]?.focus();

      press("ArrowRight");
      expect(shadow().activeElement).toBe(cards()[3]);

      press("ArrowLeft");
      expect(shadow().activeElement).toBe(cards()[2]);
    });
  });

  describe("with a search across several sources", () => {
    it("lists what it finds in every source under the name of the source, in place of the tabs", () => {
      picker.open([BLOCKS, GROUPED_PRESETS], onPick);

      type("hero");

      expect(headings("source")).toEqual(["Blocks", "Presets"]);
      expect(labels()).toEqual(["Hero", "Launch hero", "Sale hero", "Plain hero"]);
      expect(shadow().querySelector<HTMLElement>('[role="tablist"]')?.hidden).toBe(true);
      expect(shadow().querySelector(".grid")?.getAttribute("aria-label")).toBe(FOUND_LABEL);
    });

    it("leaves out a source nothing is found in, and says when nothing is found at all", () => {
      picker.open([BLOCKS, GROUPED_PRESETS], onPick);

      type("team");
      expect(headings("source")).toEqual(["Presets"]);
      expect(labels()).toEqual(["Team"]);

      type("zzz");
      expect(cards()).toEqual([]);
      expect(shadow().querySelector('[role="status"]')?.textContent).toBe(NOTHING_FOUND);
    });

    it("picks a found item with the source it is from", () => {
      picker.open([BLOCKS, GROUPED_PRESETS], onPick);
      type("hero");

      cards()[1]?.click();

      expect(onPick).toHaveBeenCalledWith({ item: GROUPED_PRESETS.items[0], sourceId: "presets" });
    });

    it("tells apart two items of one id in two sources", () => {
      const sameId: PickerSource = {
        id: "presets",
        items: [{ id: "hero", label: "Hero of a launch" }],
        label: "Presets",
      };
      picker.open([BLOCKS, sameId], onPick);
      type("hero");

      cards()[1]?.click();

      expect(onPick).toHaveBeenCalledWith({ item: sameId.items[0], sourceId: "presets" });
    });

    it("shows the tabs and the selected one again when the search is cleared", () => {
      picker.open([BLOCKS, GROUPED_PRESETS], onPick);
      tabs()[1]?.click();
      type("hero");

      type("");

      expect(shadow().querySelector<HTMLElement>('[role="tablist"]')?.hidden).toBe(false);
      expect(tabs().map((tab) => tab.getAttribute("aria-selected"))).toEqual(["false", "true"]);
      expect(labels()).toHaveLength(5);
      expect(shadow().querySelector(".grid")?.getAttribute("aria-label")).toBe("Presets");
    });

    it("searches one source alone as before, with no heading of the source", () => {
      picker.open([BLOCKS], onPick);

      type("hero");

      expect(headings("source")).toEqual([]);
      expect(labels()).toEqual(["Hero"]);
    });
  });

  describe("on its tabs, with the keys", () => {
    it("has one tab stop, the selected tab", () => {
      picker.open([BLOCKS, GROUPED_PRESETS], onPick);

      expect(tabs().map((tab) => tab.tabIndex)).toEqual([0, -1]);

      tabs()[1]?.click();

      expect(tabs().map((tab) => tab.tabIndex)).toEqual([-1, 0]);
    });

    it("goes to the next and the previous tab with the arrows, showing it, and round from the last to the first", () => {
      picker.open([BLOCKS, GROUPED_PRESETS], onPick);
      tabs()[0]?.focus();

      expect(press("ArrowRight").defaultPrevented).toBe(true);
      expect(shadow().activeElement).toBe(tabs()[1]);
      expect(tabs().map((tab) => tab.getAttribute("aria-selected"))).toEqual(["false", "true"]);
      expect(labels()).toHaveLength(5);

      press("ArrowRight");
      expect(shadow().activeElement).toBe(tabs()[0]);
      expect(labels()).toEqual(["Hero", "Cards", "Call to action"]);

      press("ArrowLeft");
      expect(shadow().activeElement).toBe(tabs()[1]);
      expect(tabs().map((tab) => tab.tabIndex)).toEqual([-1, 0]);
    });

    it("goes from a tab down to the first card of what it shows", () => {
      picker.open([BLOCKS, GROUPED_PRESETS], onPick);
      tabs()[0]?.focus();
      press("ArrowRight");

      expect(press("ArrowDown").defaultPrevented).toBe(true);

      expect(shadow().activeElement).toBe(cards()[0]);
      expect(cards()[0]?.querySelector("span")?.textContent).toBe("Launch hero");
    });

    it("leaves the arrows of the search to its text", () => {
      picker.open([BLOCKS, GROUPED_PRESETS], onPick);

      expect(press("ArrowRight").defaultPrevented).toBe(false);
      expect(tabs().map((tab) => tab.getAttribute("aria-selected"))).toEqual(["true", "false"]);
    });
  });

  it("is one dialog at a time", () => {
    picker.open([BLOCKS], onPick);
    picker.open([PRESETS], onPick);

    expect(document.querySelectorAll(`[${DATA_VE_BLOCK_PICKER_ATTR}]`)).toHaveLength(1);
    expect(labels()).toEqual(["Launch hero"]);
  });

  it("keeps its markup and styles out of the page", () => {
    picker.open([BLOCKS], onPick);

    expect(document.querySelector("style, input")).toBeNull();
  });
});
