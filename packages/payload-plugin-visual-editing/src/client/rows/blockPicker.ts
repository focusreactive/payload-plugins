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
  open(sources: readonly PickerSource[], onPick: (picked: PickedItem) => void): void;
  isOpen(): boolean;
  remove(): void;
}

export const DATA_VE_BLOCK_PICKER_ATTR = "data-ve-block-picker";

export const BLOCK_PICKER_LAYER = "block-picker";

export const NOTHING_FOUND = "Nothing found";

export const FOUND_LABEL = "Search results";

const ITEM_ID_ATTR = "data-item-id";
const SOURCE_ID_ATTR = "data-source-id";
const SELECTED_TAB_ATTR = "aria-selected";
const FOCUSABLE = "input, button:not([disabled]):not([hidden])";
const KEY_PRESSED = "keydown";
const IN_CAPTURE_PHASE = true;
const SHOWN_BY_THE_PICKER_ALONE = "manual";
const CANCEL = "cancel";

const TEMPLATE = `
<style>
  :host {
    all: initial;
    position: fixed;
    inset: 0;
    z-index: 2147483647;
    --ve-surface: #ffffff;
    --ve-border: rgba(0, 0, 0, 0.12);
    --ve-track: rgba(0, 0, 0, 0.05);
    --ve-text: #141414;
    --ve-muted: #6b6b6b;
    --ve-on: var(--ve-accent, #7c3aed);
  }
  @media (prefers-color-scheme: dark) {
    :host {
      --ve-surface: #222222;
      --ve-border: rgba(255, 255, 255, 0.14);
      --ve-track: rgba(255, 255, 255, 0.06);
      --ve-text: #f5f5f5;
      --ve-muted: #a3a3a3;
    }
  }
  .backdrop {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.45);
  }
  [role="dialog"] {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    display: flex;
    flex-direction: column;
    gap: 12px;
    box-sizing: border-box;
    width: min(760px, calc(100vw - 32px));
    height: min(640px, calc(100vh - 32px));
    padding: 16px;
    background: var(--ve-surface);
    border: 1px solid var(--ve-border);
    border-radius: 10px;
    box-shadow: 0 8px 16px rgba(0, 0, 0, 0.08), 0 24px 48px -12px rgba(0, 0, 0, 0.3);
    color: var(--ve-text);
    font: 400 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  }
  header, footer {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  h2 {
    flex: 1;
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }
  input[type="search"] {
    box-sizing: border-box;
    width: 240px;
    max-width: 50%;
    padding: 7px 10px;
    background: var(--ve-surface);
    border: 1px solid var(--ve-border);
    border-radius: 6px;
    color: inherit;
    font: inherit;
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
    border-color: transparent;
    border-radius: 6px 6px 0 0;
    background: transparent;
    color: var(--ve-muted);
  }
  [role="tab"][${SELECTED_TAB_ATTR}="true"] {
    border-bottom-color: var(--ve-on);
    color: var(--ve-text);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    align-content: start;
    flex: 1;
    gap: 8px;
    min-height: 120px;
    overflow-y: auto;
    padding: 2px;
  }
  .grid button {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px;
    background: var(--ve-track);
    border: 2px solid transparent;
    text-align: left;
  }
  .grid button:hover {
    border-color: var(--ve-on);
  }
  .grid img, .grid .plain {
    box-sizing: border-box;
    width: 100%;
    aspect-ratio: 4 / 3;
    border-radius: 4px;
    background: var(--ve-track);
  }
  .grid img {
    object-fit: cover;
  }
  .grid .plain {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 8px;
    border: 1px dashed var(--ve-border);
    color: var(--ve-muted);
    font-size: 22px;
    font-weight: 600;
  }
  .grid h3 {
    grid-column: 1 / -1;
    margin: 6px 0 0;
    color: var(--ve-muted);
    font-size: 12px;
    font-weight: 600;
  }
  .grid h3.source {
    color: var(--ve-text);
    font-size: 13px;
  }
  .grid span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 500;
  }
  p {
    margin: 0;
    color: var(--ve-muted);
  }
  p:empty {
    display: none;
  }
  .spacer {
    flex: 1;
  }
  button {
    appearance: none;
    margin: 0;
    padding: 7px 12px;
    background: var(--ve-track);
    border: 1px solid var(--ve-border);
    border-radius: 6px;
    color: inherit;
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }
  button:focus-visible, input:focus-visible {
    outline: 2px solid var(--ve-on);
    outline-offset: 1px;
  }
</style>
<div class="backdrop"></div>
<div role="dialog" aria-modal="true" aria-labelledby="ve-block-picker-title">
  <header>
    <h2 id="ve-block-picker-title">Add a block</h2>
    <input type="search" placeholder="Search" aria-label="Search">
  </header>
  <div role="tablist" hidden></div>
  <div class="grid" role="group" aria-label="Blocks"></div>
  <p role="status"></p>
  <footer>
    <span class="spacer"></span>
    <button type="button" data-action="${CANCEL}">Cancel</button>
  </footer>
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

const initialOf = (label: string): string => label.trim().charAt(0).toUpperCase();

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

export function createBlockPicker(doc: Document): BlockPicker {
  let pick: OpenPick | null = null;

  const close = () => {
    if (!pick) return;
    const { focusedBefore, host, stopListeningToKeys } = pick;
    stopListeningToKeys();
    pick = null;
    host.remove();
    if (focusedBefore instanceof HTMLElement) focusedBefore.focus();
  };

  const plainCardOf = ({ label }: PickerItem): HTMLElement => {
    const plain = doc.createElement("div");
    plain.className = "plain";
    plain.setAttribute("aria-hidden", "true");
    plain.textContent = initialOf(label);
    return plain;
  };

  const pictureOf = (item: PickerItem, imageURL: string): HTMLImageElement => {
    const image = doc.createElement("img");
    image.addEventListener("error", () => image.replaceWith(plainCardOf(item)), { once: true });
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
    card.append(item.imageURL ? pictureOf(item, item.imageURL) : plainCardOf(item), name);
    return card;
  };

  const headingOf = (text: string, className: string): HTMLElement => {
    const heading = doc.createElement("h3");
    heading.className = className;
    heading.textContent = text;
    return heading;
  };

  const cardsOf = ({ id: sourceId, items }: PickerSource, search: string): HTMLElement[] => {
    const cards: HTMLElement[] = [];
    let group: string | undefined;
    for (const item of items.filter((candidate) => matches(candidate, search))) {
      if (item.group !== undefined && item.group !== group) {
        cards.push(headingOf(item.group, GROUP_CLASS));
      }
      ({ group } = item);
      const card = cardOf(item);
      card.setAttribute(SOURCE_ID_ATTR, sourceId);
      cards.push(card);
    }
    return cards;
  };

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
    status.textContent = cards.length === 0 ? NOTHING_FOUND : "";
    tabs.hidden = open.sources.length < 2 || searchesEverySource;
    grid.setAttribute("aria-label", searchesEverySource ? FOUND_LABEL : (shown?.label ?? ""));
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
  };

  const pickCard = (open: OpenPick, event: Event) => {
    const card = event.target instanceof Element ? event.target.closest("button") : null;
    const itemId = card?.getAttribute(ITEM_ID_ATTR);
    const sourceId = card?.getAttribute(SOURCE_ID_ATTR);
    const source = open.sources.find(({ id }) => id === sourceId);
    const item = source?.items.find(({ id }) => id === itemId);
    if (!item || !source) return;
    const { onPick } = open;
    close();
    onPick({ item, sourceId: source.id });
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

  const mount = (sources: readonly PickerSource[], onPick: OpenPick["onPick"]): OpenPick => {
    const host = doc.createElement("div");
    host.setAttribute(DATA_VE_BLOCK_PICKER_ATTR, "");
    host.setAttribute(DATA_VE_LAYER_ATTR, BLOCK_PICKER_LAYER);
    host.setAttribute("popover", SHOWN_BY_THE_PICKER_ALONE);
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = TEMPLATE;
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
    grid.addEventListener("click", (event) => pickCard(open, event));
    doc.addEventListener(KEY_PRESSED, hearKey, IN_CAPTURE_PHASE);
    doc.body.append(host);
    if (typeof host.showPopover === "function") host.showPopover();
    list(open);
    search.focus();
    return open;
  };

  return {
    isOpen: () => pick !== null,
    open(sources, onPick) {
      close();
      pick = mount(sources, onPick);
    },
    remove: close,
  };
}
