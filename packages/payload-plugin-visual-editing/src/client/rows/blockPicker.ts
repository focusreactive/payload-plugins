import { type Translate, translateEnglish } from "../../translations/translate.js";
import { en } from "../../translations/messages/en.js";
import { translateMarkup } from "../translateMarkup.js";
import { focusedElementOf } from "../focusedElement.js";
import { DATA_VE_LAYER_ATTR } from "../overlay/constants.js";

export type PickerItem = {
  id: string;
  label: string;
  imageURL?: string;
  imageAltText?: string;
  group?: string;
  keywords?: readonly string[];
};

export type PickerSource = {
  id: string;
  label: string;
  items: readonly PickerItem[];
};

export type PickedItem = { sourceId: string; item: PickerItem };

export interface BlockPicker {
  open(
    sources: readonly PickerSource[],
    onPick: (picked: PickedItem) => void,
    onConsider?: (considered: PickedItem) => void
  ): void;
  isOpen(): boolean;
  remove(): void;
}

export const DATA_VE_BLOCK_PICKER_ATTR = "data-ve-block-picker";

export const BLOCK_PICKER_LAYER = "block-picker";

export const NOTHING_FOUND = en["blocks.empty"];

export const FOUND_LABEL = en["blocks.results"];

const ITEM_ID_ATTR = "data-item-id";
const SOURCE_ID_ATTR = "data-source-id";
const SELECTED_TAB_ATTR = "aria-selected";
const FOCUSABLE = "input, button:not([disabled]):not([hidden])";
const KEY_PRESSED = "keydown";
const IN_CAPTURE_PHASE = true;
const SHOWN_BY_THE_PICKER_ALONE = "manual";
const CANCEL = "cancel";

const DEFAULT_BLOCK_IMAGE = `<svg viewBox="0 0 231 151" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect width="231" height="151" class="paper"/>
  <rect x="47" y="48" width="137" height="55" rx="4" class="block"/>
  <rect x="62" y="62" width="48" height="27" rx="2" class="line"/>
  <rect x="121" y="62" width="48" height="11" rx="2" class="line"/>
  <rect x="121" y="78" width="32" height="11" rx="2" class="line"/>
</svg>`;

const TEMPLATE = `
<style>
  :host {
    all: initial;
    position: fixed;
    inset: 0;
    z-index: 2147483647;
    --ve-bg: #ffffff;
    --ve-input-bg: #ffffff;
    --ve-text: #2f2f2f;
    --ve-muted: #6b6b6b;
    --ve-border: #dddddd;
    --ve-border-hover: #a8a8a8;
    --ve-paper: #d9d9d9;
    --ve-block: #bcbcbc;
    --ve-line: #b8b8b8;
    --ve-on: var(--ve-accent, #7c3aed);
  }
  @media (prefers-color-scheme: dark) {
    :host {
      --ve-bg: #141414;
      --ve-input-bg: #222222;
      --ve-text: #ebebeb;
      --ve-muted: #9a9a9a;
      --ve-border: #3c3c3c;
      --ve-border-hover: #727272;
      --ve-paper: #3c3c3c;
      --ve-block: #575757;
      --ve-line: #6b6b6b;
    }
  }
  .backdrop {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
  }
  [role="dialog"] {
    position: absolute;
    top: max(16px, calc(50vh - 380px));
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    gap: 20px;
    box-sizing: border-box;
    width: min(1100px, calc(100vw - 32px));
    max-height: min(760px, calc(100vh - 32px));
    padding: 30px;
    background: var(--ve-bg);
    border: 1px solid var(--ve-border);
    border-radius: 4px;
    box-shadow: 0 2px 3px rgba(0, 2, 4, 0.05), 0 20px 60px -10px rgba(0, 2, 4, 0.3);
    color: var(--ve-text);
    font: 400 13px/20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, "Fira Sans", "Droid Sans", "Helvetica Neue", sans-serif;
  }
  @media (max-width: 600px) {
    [role="dialog"] {
      padding: 16px;
      gap: 16px;
    }
  }
  header {
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding-right: 40px;
  }
  h2 {
    margin: 0;
    font-size: 26px;
    font-weight: 500;
    line-height: 32px;
  }
  input[type="search"] {
    box-sizing: border-box;
    width: 100%;
    height: 40px;
    padding: 8px 15px;
    background: var(--ve-input-bg);
    border: 1px solid var(--ve-border);
    border-radius: 3px;
    box-shadow: 0 2px 2px -1px rgba(0, 0, 0, 0.1);
    color: inherit;
    font: inherit;
  }
  input[type="search"]:hover {
    border-color: var(--ve-border-hover);
  }
  [role="tablist"] {
    display: flex;
    gap: 4px;
    border-bottom: 1px solid var(--ve-border);
  }
  [role="tablist"][hidden] {
    display: none;
  }
  [role="tab"] {
    padding: 8px 12px;
    border: 0;
    border-bottom: 2px solid transparent;
    border-radius: 0;
    background: transparent;
    color: var(--ve-muted);
    font-weight: 500;
  }
  [role="tab"][${SELECTED_TAB_ATTR}="true"] {
    border-bottom-color: var(--ve-text);
    color: var(--ve-text);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
    align-content: start;
    flex: 0 1 auto;
    gap: 20px;
    min-height: 0;
    overflow-y: auto;
    padding: 4px;
    margin: -4px;
  }
  @media (max-width: 600px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }
  }
  .grid button {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 10px;
    background: var(--ve-input-bg);
    border: 1px solid var(--ve-border);
    border-radius: 4px;
    box-shadow: 0 4px 8px -3px rgba(0, 0, 0, 0.1);
    text-align: center;
    transition: border-color 0.1s, box-shadow 0.1s;
  }
  .grid button:hover {
    border-color: var(--ve-border-hover);
    box-shadow: 0 4px 12px -3px rgba(0, 0, 0, 0.16);
  }
  .grid img, .grid .plain {
    display: block;
    box-sizing: border-box;
    width: 100%;
    aspect-ratio: 3 / 2;
    border-radius: 2px;
  }
  .grid img {
    object-fit: cover;
  }
  .grid .plain svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  .plain .paper {
    fill: var(--ve-paper);
  }
  .plain .block {
    fill: var(--ve-block);
  }
  .plain .line {
    fill: var(--ve-line);
  }
  .grid h3 {
    grid-column: 1 / -1;
    margin: 10px 0 -5px;
    font-size: 20px;
    font-weight: 500;
    line-height: 24px;
  }
  .grid h3:first-child {
    margin-top: 0;
  }
  .grid h3.source {
    color: var(--ve-muted);
    font-size: 13px;
    font-weight: 600;
    line-height: 20px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .grid span {
    padding: 15px 10px 5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }
  p {
    margin: 0;
    color: var(--ve-muted);
  }
  p:empty,
  .grid:empty {
    display: none;
  }
  button {
    appearance: none;
    margin: 0;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  [data-action="${CANCEL}"] {
    position: absolute;
    top: 30px;
    right: 30px;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    background: transparent;
    border: 0;
    border-radius: 3px;
    font-size: 24px;
    line-height: 1;
  }
  [data-action="${CANCEL}"]:hover {
    background: var(--ve-border);
  }
  @media (max-width: 600px) {
    [data-action="${CANCEL}"] {
      top: 16px;
      right: 16px;
    }
  }
  button:focus-visible, input:focus-visible {
    outline: 2px solid var(--ve-on);
    outline-offset: 2px;
  }
</style>
<div class="backdrop"></div>
<div role="dialog" aria-modal="true" aria-labelledby="ve-block-picker-title">
  <header>
    <h2 id="ve-block-picker-title" data-ve-message="blocks.add"></h2>
    <input type="search" data-ve-placeholder="blocks.search" data-ve-label="common.search">
  </header>
  <div role="tablist" hidden></div>
  <p role="status"></p>
  <div class="grid" role="group" data-ve-label="blocks.title"></div>
  <button type="button" data-action="${CANCEL}" data-ve-label="common.close" data-ve-title="common.close">×</button>
</div>
`;

type Parts = {
  backdrop: HTMLElement;
  search: HTMLInputElement;
  tabs: HTMLElement;
  grid: HTMLElement;
  status: HTMLElement;
  cancel: HTMLButtonElement;
};

type OpenPick = {
  host: HTMLElement;
  parts: Parts;
  sources: readonly PickerSource[];
  shownSourceId: string;
  focusedBefore: Element | null;
  onPick: (picked: PickedItem) => void;
  stopListeningToKeys: () => void;
};

const partsOf = (shadow: ShadowRoot): Parts => ({
  backdrop: shadow.querySelector(".backdrop") as HTMLElement,
  cancel: shadow.querySelector(`[data-action="${CANCEL}"]`) as HTMLButtonElement,
  grid: shadow.querySelector(".grid") as HTMLElement,
  search: shadow.querySelector("input") as HTMLInputElement,
  status: shadow.querySelector('[role="status"]') as HTMLElement,
  tabs: shadow.querySelector('[role="tablist"]') as HTMLElement,
});

const matches = ({ group = "", keywords = [], label }: PickerItem, search: string): boolean => {
  const sought = search.trim().toLowerCase();
  return [label, group, ...keywords].some((text) => text.toLowerCase().includes(sought));
};

const NO_SOURCE: PickerSource = { id: "", items: [], label: "" };

const GROUP_CLASS = "group";

const SOURCE_CLASS = "source";

const UNGROUPED = Symbol("ungrouped");

const groupsOf = (items: readonly PickerItem[]): Map<string | typeof UNGROUPED, PickerItem[]> => {
  const groups = new Map<string | typeof UNGROUPED, PickerItem[]>([[UNGROUPED, []]]);
  for (const item of items) {
    const group = item.group ?? UNGROUPED;
    groups.set(group, [...(groups.get(group) ?? []), item]);
  }
  return groups;
};

const NOT_A_CARD = -1;

const keepTheFocus = (event: Event) => {
  const [pressed] = event.composedPath();
  if (pressed instanceof Element && pressed.closest(FOCUSABLE)) return;
  event.preventDefault();
};

const DOWN_KEY = "ArrowDown";

const UP_KEY = "ArrowUp";

const STEPS_ALONG_THE_ROW: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 };

const ROW_OUTWEIGHS_COLUMN = 10_000;

const cardInTheRowBeside = (
  cards: readonly HTMLElement[],
  from: HTMLElement,
  isBelow: boolean
): HTMLElement | undefined => {
  const { left, top } = from.getBoundingClientRect();
  const distanceOf = (card: HTMLElement): number => {
    const box = card.getBoundingClientRect();
    return Math.abs(box.top - top) * ROW_OUTWEIGHS_COLUMN + Math.abs(box.left - left);
  };
  const isBeyond = (card: HTMLElement): boolean => {
    const box = card.getBoundingClientRect();
    return isBelow ? box.top > top : box.top < top;
  };
  let nearest: HTMLElement | undefined;
  for (const card of cards.filter(isBeyond)) {
    if (!nearest || distanceOf(card) < distanceOf(nearest)) nearest = card;
  }
  return nearest;
};

const shownSourceOf = (open: OpenPick): PickerSource | undefined =>
  open.sources.find(({ id }) => id === open.shownSourceId);

export const OPENED_JUST_NOW_MS = 700;

const isTheRestOfADoubleClick = ({ detail }: MouseEvent): boolean => detail > 1;

export function createBlockPicker(doc: Document, t: Translate = translateEnglish): BlockPicker {
  let pick: OpenPick | null = null;

  const close = () => {
    if (!pick) return;
    const { focusedBefore, host, stopListeningToKeys } = pick;
    stopListeningToKeys();
    pick = null;
    host.remove();
    if (focusedBefore instanceof HTMLElement) focusedBefore.focus();
  };

  const plainCardOf = (): HTMLElement => {
    const plain = doc.createElement("div");
    plain.className = "plain";
    plain.setAttribute("aria-hidden", "true");
    // security-allow raw-html: a constant image of the plugin, no document data
    plain.innerHTML = DEFAULT_BLOCK_IMAGE;
    return plain;
  };

  const pictureOf = (item: PickerItem, imageURL: string): HTMLImageElement => {
    const image = doc.createElement("img");
    image.addEventListener("error", () => image.replaceWith(plainCardOf()), { once: true });
    image.src = imageURL;
    image.alt = item.imageAltText ?? "";
    image.loading = "lazy";
    return image;
  };

  const cardOf = (item: PickerItem): HTMLButtonElement => {
    const card = doc.createElement("button");
    card.type = "button";
    card.setAttribute(ITEM_ID_ATTR, item.id);
    const name = doc.createElement("span");
    name.textContent = item.label;
    card.append(item.imageURL ? pictureOf(item, item.imageURL) : plainCardOf(), name);
    return card;
  };

  const headingOf = (text: string, className: string): HTMLElement => {
    const heading = doc.createElement("h3");
    heading.className = className;
    heading.textContent = text;
    return heading;
  };

  const cardsOf = ({ id: sourceId, items }: PickerSource, search: string): HTMLElement[] =>
    [...groupsOf(items.filter((candidate) => matches(candidate, search)))].flatMap(
      ([group, grouped]) => {
        const cards = grouped.map((item) => {
          const card = cardOf(item);
          card.setAttribute(SOURCE_ID_ATTR, sourceId);
          return card;
        });
        return group === UNGROUPED ? cards : [headingOf(group, GROUP_CLASS), ...cards];
      }
    );

  const cardsOfEverySource = (open: OpenPick, search: string): HTMLElement[] =>
    open.sources.flatMap((source) => {
      const cards = cardsOf(source, search);
      return cards.length > 0 ? [headingOf(source.label, SOURCE_CLASS), ...cards] : [];
    });

  const list = (open: OpenPick) => {
    const { grid, search, status, tabs } = open.parts;
    const searchesEverySource = search.value.trim() !== "" && open.sources.length > 1;
    const shown = shownSourceOf(open);
    const cards = searchesEverySource
      ? cardsOfEverySource(open, search.value)
      : cardsOf(shown ?? NO_SOURCE, search.value);
    grid.replaceChildren(...cards);
    status.textContent = cards.length === 0 ? t("blocks.empty") : "";
    tabs.hidden = open.sources.length < 2 || searchesEverySource;
    grid.setAttribute(
      "aria-label",
      searchesEverySource ? t("blocks.results") : (shown?.label ?? "")
    );
    for (const tab of tabs.querySelectorAll("button")) {
      const isShown = tab.getAttribute(SOURCE_ID_ATTR) === open.shownSourceId;
      tab.setAttribute(SELECTED_TAB_ATTR, String(isShown));
      tab.tabIndex = isShown ? 0 : -1;
    }
  };

  const tabOf = ({ id, label }: PickerSource): HTMLButtonElement => {
    const tab = doc.createElement("button");
    tab.type = "button";
    tab.setAttribute("role", "tab");
    tab.setAttribute(SOURCE_ID_ATTR, id);
    tab.textContent = label;
    return tab;
  };

  const showSource = (open: OpenPick, event: Event) => {
    const tab = event.target instanceof Element ? event.target.closest("button") : null;
    const sourceId = tab?.getAttribute(SOURCE_ID_ATTR);
    if (!sourceId) return;
    open.shownSourceId = sourceId;
    list(open);
    open.parts.grid.scrollTop = 0;
  };

  const cardUnder = (open: OpenPick, event: Event): PickedItem | null => {
    const card = event.target instanceof Element ? event.target.closest("button") : null;
    const itemId = card?.getAttribute(ITEM_ID_ATTR);
    const sourceId = card?.getAttribute(SOURCE_ID_ATTR);
    const source = open.sources.find(({ id }) => id === sourceId);
    const item = source?.items.find(({ id }) => id === itemId);
    return item && source ? { item, sourceId: source.id } : null;
  };

  const pickCard = (open: OpenPick, event: Event) => {
    const picked = cardUnder(open, event);
    if (!picked) return;
    const { onPick } = open;
    close();
    onPick(picked);
  };

  const focusableIn = (open: OpenPick): HTMLElement[] =>
    Array.from(open.host.shadowRoot?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);

  const takeFocusBack = (open: OpenPick): boolean => {
    const focusable = focusableIn(open);
    const focused = open.host.shadowRoot?.activeElement;
    if (focused && focusable.includes(focused as HTMLElement)) return false;
    focusable.at(0)?.focus();
    return true;
  };

  const keepFocusInside = (open: OpenPick, event: KeyboardEvent) => {
    const focusable = focusableIn(open);
    const first = focusable.at(0);
    const last = focusable.at(-1);
    const focused = open.host.shadowRoot?.activeElement;
    if (!first || !last) return;
    if (event.shiftKey && focused === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && focused === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const moveAmongCards = (open: OpenPick, event: KeyboardEvent): boolean => {
    const cards = [...open.parts.grid.querySelectorAll<HTMLButtonElement>("button")];
    const focused = open.host.shadowRoot?.activeElement;
    const position = cards.indexOf(focused as HTMLButtonElement);
    if (position === NOT_A_CARD) {
      if (focused !== open.parts.search || event.key !== DOWN_KEY) return false;
      event.preventDefault();
      cards[0]?.focus();
      return true;
    }
    const alongTheRow = STEPS_ALONG_THE_ROW[event.key];
    if (alongTheRow === undefined && event.key !== DOWN_KEY && event.key !== UP_KEY) return false;
    const from = cards[position] as HTMLButtonElement;
    const next =
      alongTheRow === undefined
        ? cardInTheRowBeside(cards, from, event.key === DOWN_KEY)
        : cards[position + alongTheRow];
    event.preventDefault();
    if (next) next.focus();
    else if (event.key === UP_KEY) open.parts.search.focus();
    return true;
  };

  const moveAmongTabs = (open: OpenPick, event: KeyboardEvent): boolean => {
    const tabs = [...open.parts.tabs.querySelectorAll<HTMLButtonElement>("button")];
    const position = tabs.indexOf(open.host.shadowRoot?.activeElement as HTMLButtonElement);
    if (position === NOT_A_CARD) return false;
    if (event.key === DOWN_KEY) {
      event.preventDefault();
      open.parts.grid.querySelector<HTMLButtonElement>("button")?.focus();
      return true;
    }
    const alongTheTabs = STEPS_ALONG_THE_ROW[event.key];
    if (alongTheTabs === undefined) return false;
    const next = tabs.at((position + alongTheTabs) % tabs.length);
    event.preventDefault();
    open.shownSourceId = next?.getAttribute(SOURCE_ID_ATTR) ?? open.shownSourceId;
    list(open);
    next?.focus();
    return true;
  };

  const onKeyOfThePage = (open: OpenPick, event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (moveAmongTabs(open, event) || moveAmongCards(open, event)) return;
    const wasOutside = takeFocusBack(open);
    if (event.key !== "Tab") return;
    if (wasOutside) event.preventDefault();
    else keepFocusInside(open, event);
  };

  const considerOnce = (
    open: OpenPick,
    onConsider: (considered: PickedItem) => void
  ): ((event: Event) => void) => {
    const considered = new Set<string>();
    return (event) => {
      const card = cardUnder(open, event);
      const key = card && JSON.stringify([card.sourceId, card.item.id]);
      if (!card || !key || considered.has(key)) return;
      considered.add(key);
      onConsider(card);
    };
  };

  const mount = (
    sources: readonly PickerSource[],
    onPick: OpenPick["onPick"],
    onConsider?: (considered: PickedItem) => void
  ): OpenPick => {
    const host = doc.createElement("div");
    host.setAttribute(DATA_VE_BLOCK_PICKER_ATTR, "");
    host.setAttribute(DATA_VE_LAYER_ATTR, BLOCK_PICKER_LAYER);
    host.setAttribute("popover", SHOWN_BY_THE_PICKER_ALONE);
    const shadow = host.attachShadow({ mode: "open" });
    // security-allow raw-html: a constant template of the plugin, no document data
    shadow.innerHTML = TEMPLATE;
    translateMarkup(shadow, t);
    shadow.addEventListener("mousedown", keepTheFocus);
    const open: OpenPick = {
      focusedBefore: focusedElementOf(doc),
      host,
      onPick,
      parts: partsOf(shadow),
      shownSourceId: sources[0]?.id ?? "",
      sources,
      stopListeningToKeys: () => undefined,
    };
    const hearKey = (event: KeyboardEvent) => onKeyOfThePage(open, event);
    open.stopListeningToKeys = () =>
      doc.removeEventListener(KEY_PRESSED, hearKey, IN_CAPTURE_PHASE);
    const { backdrop, cancel, grid, search, tabs } = open.parts;
    tabs.replaceChildren(...sources.map(tabOf));
    const openedAt = Date.now();
    backdrop.addEventListener("click", (event) => {
      const isRightAfterItOpened = Date.now() - openedAt < OPENED_JUST_NOW_MS;
      if (isTheRestOfADoubleClick(event) || isRightAfterItOpened) search.focus();
      else close();
    });
    cancel.addEventListener("click", close);
    search.addEventListener("input", () => list(open));
    tabs.addEventListener("click", (event) => showSource(open, event));
    grid.addEventListener("click", (event) => {
      const isRightAfterItOpened = Date.now() - openedAt < OPENED_JUST_NOW_MS;
      if (isTheRestOfADoubleClick(event) || (event.detail > 0 && isRightAfterItOpened)) return;
      pickCard(open, event);
    });
    if (onConsider) {
      const consider = considerOnce(open, onConsider);
      grid.addEventListener("pointerover", consider);
      grid.addEventListener("focusin", consider);
    }
    doc.addEventListener(KEY_PRESSED, hearKey, IN_CAPTURE_PHASE);
    doc.body.append(host);
    if (typeof host.showPopover === "function") host.showPopover();
    list(open);
    search.focus();
    return open;
  };

  return {
    isOpen: () => pick !== null,
    open(sources, onPick, onConsider) {
      close();
      pick = mount(sources, onPick, onConsider);
    },
    remove: close,
  };
}
