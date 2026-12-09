import { type MessageKey, type Translate, translateEnglish } from "../../translations/translate.js";
import { en } from "../../translations/messages/en.js";
import { translateMarkup } from "../translateMarkup.js";
import type { BadgeSide } from "../overlay/editBadge.js";
import type { Measure } from "../overlay/targetGeometry.js";
import type { RowAvailability, RowVisibilityChange } from "./rowAvailability.js";

import {
  ACCENT_TEXT_VAR,
  ACCENT_VAR,
  DATA_VE_ACTION_ATTR,
  DATA_VE_LAYER_ATTR,
  LABEL_CLASS,
} from "../overlay/constants.js";
import { placeFrame } from "../overlay/frameLayer.js";
import { DATA_VE_TOGGLE_ATTR } from "../toggle.js";
import { hasArea, liveMeasure, measureTargets } from "../overlay/targetGeometry.js";
import type { VeRowSide } from "../../shared/protocol.js";
import type { EdgeOfTheFrame } from "./rowToolbarPlace.js";

import { isFreeFor, placeOnEdge, placeRowToolbar } from "./rowToolbarPlace.js";
import { zoomOf } from "../overlay/zoom.js";

export type RowToolbarState = Omit<RowAvailability, "visibility"> & {
  hasParent: boolean;
  isBesideItsRows?: boolean;
  isHidden?: boolean;
  owner?: string | null;
  visibility?: RowVisibilityChange | null;
};

export type RowToolbarActions = {
  add(side: VeRowSide): void;
  prepareAdd?(): void;
  move(by: -1 | 1): void;
  duplicate(): void;
  setVisibility(hidden: boolean): void;
  remove(): void;
  selectParent(): void;
  leave(): void;
};

export interface RowToolbar {
  listen(actions: RowToolbarActions): void;
  show(root: HTMLElement, state: RowToolbarState): void;
  showEmpty(root: HTMLElement, hasParent: boolean): void;
  hide(): void;
  holds(node: unknown): boolean;
  setBusy(isBusy: boolean): void;
  rect(): DOMRect | null;
  followTheBadge(isPointerOnTheRow: boolean): void;
  holdStill(isHeld: boolean): void;
  placeAgain(): void;
  taken(): DOMRect[];
  onPlaced(listener: () => void): void;
  holdsFocus(): boolean;
  focus(): void;
  waitToAdd(isWaiting: boolean): void;
  dispose(): void;
}

export const ROWS_LAYER = "rows";

const BUSY_ATTR = "aria-busy";

const UNAVAILABLE_ATTR = "aria-disabled";

export const DATA_VE_ROW_FRAME_ATTR = "data-ve-row-frame";

export const DATA_VE_ROW_ACTION_ATTR = "data-ve-row-action";

export const ROW_ACTIONS = {
  addAfter: "add-after",
  addBefore: "add-before",
  confirmRemoval: "confirm-removal",
  down: "down",
  duplicate: "duplicate",
  keepRow: "keep-row",
  parent: "parent",
  remove: "remove",
  up: "up",
  visibility: "visibility",
} as const;

export const DATA_VE_ROW_HIDDEN_FRAME_ATTR = "data-ve-row-frame-hidden";

export const DATA_VE_ROW_OWNER_ATTR = "data-ve-row-owner";

export const HIDE_LABEL = en["rows.hide"];

export const SHOW_LABEL = en["rows.show"];

type RowAction = (typeof ROW_ACTIONS)[keyof typeof ROW_ACTIONS];

const FRAME_WIDTH = 1;

const BADGE_LAYER = `[${DATA_VE_LAYER_ATTR}="badge"]`;

const TOGGLE = `[${DATA_VE_TOGGLE_ATTR}]`;

const STATUS = `[${DATA_VE_LAYER_ATTR}="status"]`;

const PARTS_THAT_STAY_PUT = `${TOGGLE}, ${STATUS}`;

const BADGE_PARTS = `.${LABEL_CLASS}, [${DATA_VE_ACTION_ATTR}]`;

const RADIUS_ASIDE = "6px";

const RADIUS_BY_SIDE: Record<BadgeSide, string> = {
  above: "6px 6px 0 0",
  below: "0 0 6px 6px",
  inside: "0 0 6px 0",
};

const ICON = (paths: string): string =>
  `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

const PLUS_ICON = ICON('<path d="M8 3v10"/><path d="M3 8h10"/>');

const EYE = '<path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8z"/>';

const SHOW_ICON = ICON(`${EYE}<circle cx="8" cy="8" r="2"/>`);

const HIDE_ICON = ICON(`${EYE}<path d="M2.5 2.5l11 11"/>`);

const ICONS: Record<Exclude<RowAction, "confirm-removal" | "keep-row">, string> = {
  "add-after": PLUS_ICON,
  "add-before": PLUS_ICON,
  down: ICON('<path d="M8 3v10"/><path d="M4 9l4 4 4-4"/>'),
  duplicate: ICON(
    '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/>'
  ),
  parent: ICON('<path d="M12.5 13.5v-6a2 2 0 0 0-2-2h-7"/><path d="M6.5 2.5l-3 3 3 3"/>'),
  remove: ICON(
    '<path d="M2.5 4.5h11"/><path d="M6 4.5v-2h4v2"/><path d="M4 4.5l.6 8a1 1 0 0 0 1 1h4.8a1 1 0 0 0 1-1l.6-8"/>'
  ),
  up: ICON('<path d="M8 13V3"/><path d="M4 7l4-4 4 4"/>'),
  visibility: HIDE_ICON,
};

const LABELS: Record<RowAction, MessageKey> = {
  "add-after": "rows.addAfter",
  "add-before": "rows.addBefore",
  "confirm-removal": "common.yes",
  down: "rows.moveDown",
  duplicate: "rows.duplicate",
  "keep-row": "common.no",
  parent: "rows.parent",
  remove: "rows.delete",
  up: "rows.moveUp",
  visibility: "rows.hide",
};

const iconButton = (action: keyof typeof ICONS): string =>
  `<button type="button" ${DATA_VE_ROW_ACTION_ATTR}="${action}" data-ve-label="${LABELS[action]}" data-ve-title="${LABELS[action]}">${ICONS[action]}</button>`;

const plusButton = (action: "add-after" | "add-before"): string =>
  `<button type="button" class="plus" ${DATA_VE_ROW_ACTION_ATTR}="${action}" data-ve-label="${LABELS[action]}" data-ve-title="${LABELS[action]}">${ICONS[action]}</button>`;

const textButton = (action: "confirm-removal" | "keep-row"): string =>
  `<button type="button" ${DATA_VE_ROW_ACTION_ATTR}="${action}" data-ve-message="${LABELS[action]}"></button>`;

const TEMPLATE = `
<style>
  :host {
    all: initial;
    position: fixed;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
    z-index: 2147483646;
    pointer-events: none;
    --ve-row-accent: var(${ACCENT_VAR}, #7c3aed);
    --ve-row-accent-text: var(${ACCENT_TEXT_VAR}, #ffffff);
  }
  [${DATA_VE_ROW_FRAME_ATTR}] {
    position: absolute;
    top: 0;
    left: 0;
    display: none;
    box-sizing: border-box;
    border: ${FRAME_WIDTH}px dashed var(--ve-row-accent);
    border-radius: 4px;
    pointer-events: none;
  }
  [${DATA_VE_ROW_FRAME_ATTR}][${DATA_VE_ROW_HIDDEN_FRAME_ATTR}] {
    border-style: dotted;
    border-width: ${FRAME_WIDTH * 2}px;
    background: repeating-linear-gradient(
      135deg,
      transparent 0 10px,
      color-mix(in srgb, var(--ve-row-accent) 12%, transparent) 10px 20px
    );
  }
  [role="toolbar"] {
    position: absolute;
    top: 0;
    left: 0;
    display: none;
    align-items: center;
    gap: 2px;
    padding: 2px;
    background: var(--ve-row-accent);
    color: var(--ve-row-accent-text);
    border-radius: 6px;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12), 0 6px 16px -6px rgba(0, 0, 0, 0.3);
    font: 500 12px/16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    pointer-events: auto;
    white-space: nowrap;
  }
  [role="group"] {
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }
  [${DATA_VE_ROW_OWNER_ATTR}] {
    max-width: 120px;
    padding: 0 6px;
    overflow: hidden;
    font: 600 11px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  [${DATA_VE_ROW_OWNER_ATTR}][hidden] {
    display: none;
  }
  [role="group"][hidden] {
    display: none;
  }
  span {
    padding: 0 6px;
  }
  button {
    appearance: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 24px;
    height: 24px;
    margin: 0;
    padding: 0 4px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  button[hidden] {
    display: none;
  }
  button:hover:not(:disabled) {
    background: color-mix(in srgb, var(--ve-row-accent-text) 22%, transparent);
  }
  button:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .plus {
    position: absolute;
    top: 0;
    left: 0;
    display: none;
    width: 22px;
    min-width: 22px;
    height: 22px;
    padding: 0;
    border-radius: 50%;
    background: var(--ve-row-accent);
    color: var(--ve-row-accent-text);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12), 0 4px 10px -4px rgba(0, 0, 0, 0.3);
    pointer-events: auto;
  }
  .plus:hover:not(:disabled) {
    background: var(--ve-row-accent);
    filter: brightness(1.15);
  }
  .plus[aria-busy="true"] {
    cursor: progress;
    opacity: 0.6;
  }
  button:focus-visible {
    outline: 2px solid var(--ve-row-accent-text);
    outline-offset: -2px;
  }
</style>
<div ${DATA_VE_ROW_FRAME_ATTR}></div>
<div role="toolbar" data-ve-label="rows.actions">
  <div role="group">${iconButton("parent")}${iconButton("up")}${iconButton("down")}${iconButton("duplicate")}${iconButton("visibility")}${iconButton("remove")}</div>
  <div role="group" hidden><span data-ve-message="rows.confirmDelete"></span>${textButton("confirm-removal")}${textButton("keep-row")}</div>
  <span ${DATA_VE_ROW_OWNER_ATTR} hidden></span>
</div>
${plusButton("add-before")}${plusButton("add-after")}
`;

type Plus = { button: HTMLButtonElement; edge: EdgeOfTheFrame };

const nameTheButton = (button: HTMLButtonElement, label: string) => {
  button.setAttribute("aria-label", label);
  button.title = label;
};

const isOffered = (button: HTMLButtonElement): boolean =>
  !button.disabled &&
  !button.hidden &&
  !button.parentElement?.hidden &&
  button.style.display !== "none";

const ACTIONS_OF_A_ROW = [
  ROW_ACTIONS.up,
  ROW_ACTIONS.down,
  ROW_ACTIONS.duplicate,
  ROW_ACTIONS.remove,
] as const;

const NEXT_KEY = "ArrowRight";

const PREVIOUS_KEY = "ArrowLeft";

const LEAVE_KEY = "Escape";

const widthOfTheViewport = (): number => document.documentElement.clientWidth || window.innerWidth;

const isTheSameBox = (one: DOMRect, other: DOMRect): boolean =>
  Math.abs(one.left - other.left) < 1 &&
  Math.abs(one.top - other.top) < 1 &&
  Math.abs(one.width - other.width) < 1 &&
  Math.abs(one.height - other.height) < 1;

const isInTheViewport = ({ bottom, height, top, width }: DOMRect): boolean =>
  (width > 0 || height > 0) && bottom > 0 && top < window.innerHeight;

export function createRowToolbar(
  measure: Measure = liveMeasure,
  t: Translate = translateEnglish
): RowToolbar {
  const host = document.createElement("div");
  host.setAttribute(DATA_VE_LAYER_ATTR, ROWS_LAYER);
  const shadow = host.attachShadow({ mode: "open" });
  // security-allow raw-html: a constant template of the plugin, no document data
  shadow.innerHTML = TEMPLATE;
  translateMarkup(shadow, t);
  document.body.append(host);

  const frame = shadow.querySelector<HTMLElement>(`[${DATA_VE_ROW_FRAME_ATTR}]`) as HTMLElement;
  const toolbar = shadow.querySelector<HTMLElement>('[role="toolbar"]') as HTMLElement;
  const [rowActions, confirmation] = [
    ...shadow.querySelectorAll<HTMLElement>('[role="group"]'),
  ] as [HTMLElement, HTMLElement];
  const buttonOf = (action: RowAction): HTMLButtonElement =>
    shadow.querySelector<HTMLButtonElement>(
      `[${DATA_VE_ROW_ACTION_ATTR}="${action}"]`
    ) as HTMLButtonElement;

  let shownRoot: HTMLElement | null = null;
  let hasToolbar = true;
  let frameRequest = 0;
  let actions: RowToolbarActions | null = null;
  let hidesTheRow = true;
  let placedAt: DOMRect | null = null;
  let watchedBadges: readonly HTMLElement[] = [];
  let followsTheBadge = true;
  let placedFor: HTMLElement | null = null;
  let rowAtPlacing: DOMRect | null = null;
  let isHeldStill = false;
  let placedListener: (() => void) | null = null;
  let shownPluses: readonly Plus[] = [];
  let plusesAt: DOMRect[] = [];
  let badgeAt: DOMRect[] = [];
  let avoidedForTheRow: DOMRect[] = [];

  const plusBefore = buttonOf(ROW_ACTIONS.addBefore);
  const plusAfter = buttonOf(ROW_ACTIONS.addAfter);

  const waitToAdd = (isWaiting: boolean) => {
    for (const plus of [plusBefore, plusAfter]) {
      if (isWaiting) {
        plus.setAttribute(BUSY_ATTR, "true");
        plus.setAttribute(UNAVAILABLE_ATTR, "true");
      } else {
        plus.removeAttribute(BUSY_ATTR);
        plus.removeAttribute(UNAVAILABLE_ATTR);
      }
    }
  };

  const showOwner = (owner: string | null) => {
    const label = shadow.querySelector<HTMLElement>(`[${DATA_VE_ROW_OWNER_ATTR}]`);
    if (!label) return;
    label.hidden = owner === null;
    label.textContent = owner ?? "";
  };

  const showVisibility = ({ isHidden = false, visibility = null }: RowToolbarState) => {
    const button = buttonOf(ROW_ACTIONS.visibility);
    hidesTheRow = visibility !== "show";
    button.hidden = visibility === null;
    // security-allow raw-html: one of the plugin's constant SVG icons
    button.innerHTML = hidesTheRow ? HIDE_ICON : SHOW_ICON;
    nameTheButton(button, t(hidesTheRow ? "rows.hide" : "rows.show"));
    frame.toggleAttribute(DATA_VE_ROW_HIDDEN_FRAME_ATTR, isHidden);
  };

  const askToConfirm = (isAsked: boolean) => {
    rowActions.hidden = isAsked;
    confirmation.hidden = !isAsked;
  };

  const placing = { now: (): void => undefined };

  const schedulePlacing = () => {
    if (frameRequest !== 0 || !shownRoot) return;
    frameRequest = requestAnimationFrame(() => placing.now());
  };

  const badgeChanges = new MutationObserver(schedulePlacing);

  const watchTheBadges = (badgeLayers: readonly HTMLElement[]) => {
    const isWatched =
      badgeLayers.length === watchedBadges.length &&
      badgeLayers.every((layer, position) => layer === watchedBadges[position]);
    if (isWatched) return;
    badgeChanges.disconnect();
    watchedBadges = badgeLayers;
    for (const layer of badgeLayers) {
      badgeChanges.observe(layer, { attributeFilter: ["style"], subtree: true });
    }
  };

  const obstaclesOfTheBadge = (): DOMRect[] => {
    const badgeLayers = [...document.querySelectorAll<HTMLElement>(BADGE_LAYER)];
    watchTheBadges(badgeLayers);
    return badgeLayers
      .filter((layer) => layer.style.visibility === "visible")
      .flatMap((layer) => [...layer.querySelectorAll<HTMLElement>(BADGE_PARTS)])
      .filter((part) => part.style.display !== "none")
      .map((part) => measure.boxOf(part))
      .filter(hasArea);
  };

  const obstaclesThatStayPut = (): DOMRect[] =>
    [...document.querySelectorAll<HTMLElement>(PARTS_THAT_STAY_PUT)]
      .map((part) => measure.boxOf(part))
      .filter(hasArea);

  const obstaclesKeptClear = (): DOMRect[] => {
    const ofTheBadge = followsTheBadge ? obstaclesOfTheBadge() : [];
    if (ofTheBadge.length > 0) avoidedForTheRow = ofTheBadge;
    return [...avoidedForTheRow, ...obstaclesThatStayPut()];
  };

  const placeAnew = () => {
    avoidedForTheRow = [];
    placedFor = null;
    schedulePlacing();
  };

  const edgesOfTheRows = (
    root: HTMLElement,
    isBesideItsRows: boolean
  ): [EdgeOfTheFrame, EdgeOfTheFrame] => {
    if (!isBesideItsRows) return ["top", "bottom"];
    return measure.styleOf(root)?.direction === "rtl" ? ["right", "left"] : ["left", "right"];
  };

  const placePluses = (rect: DOMRect | null, obstacles: readonly DOMRect[]) => {
    const pluses = rect ? shownPluses : [];
    for (const button of [plusBefore, plusAfter]) {
      const isWanted = pluses.some((plus) => plus.button === button);
      button.style.display = isWanted ? "inline-flex" : "none";
    }
    const viewport = { height: window.innerHeight, width: widthOfTheViewport() };
    const placed = pluses.map(({ button, edge }) => {
      const size = measure.boxOf(button);
      const at = rect && placeOnEdge({ edge, obstacles, size, target: rect, viewport });
      return { at, button, size, zoom: zoomOf(button) };
    });
    plusesAt = [];
    for (const { at, button, size, zoom } of placed) {
      if (at) {
        button.style.transform = `translate(${at.left / zoom}px, ${at.top / zoom}px)`;
        plusesAt.push(new DOMRect(at.left, at.top, size.width, size.height));
      } else button.style.display = "none";
    }
  };

  const place = () => {
    frameRequest = 0;
    if (!shownRoot?.isConnected) {
      frame.style.display = "none";
      toolbar.style.display = "none";
      placedAt = null;
      badgeAt = [];
      placePluses(null, []);
      return;
    }
    const geometry = measureTargets(null, measure);
    const rect = geometry.boxOf(shownRoot);
    placeFrame(frame, shownRoot, FRAME_WIDTH, geometry);
    const isShown = isInTheViewport(rect) && hasToolbar;
    toolbar.style.display = isShown ? "inline-flex" : "none";
    const placedBefore = placedAt;
    placedAt = null;
    const wasPlacedFor = placedFor;
    const staysForItsRow = !followsTheBadge && placedFor === shownRoot;
    if (isShown && (isHeldStill || staysForItsRow) && placedBefore) {
      placedAt = placedBefore;
      return;
    }
    placedFor = shownRoot;
    badgeAt = obstaclesKeptClear();
    const covers = geometry.coversOver(shownRoot);
    if (!isShown) {
      placePluses(isInTheViewport(rect) ? rect : null, [...badgeAt, ...covers]);
      return;
    }
    const viewport = { height: window.innerHeight, width: widthOfTheViewport() };
    const isTheSameRowWhereItWas = rowAtPlacing !== null && isTheSameBox(rowAtPlacing, rect);
    if (
      isTheSameRowWhereItWas &&
      wasPlacedFor === shownRoot &&
      placedBefore &&
      isFreeFor(placedBefore, { obstacles: badgeAt, viewport })
    ) {
      placedAt = placedBefore;
      placePluses(rect, [placedAt, ...badgeAt, ...covers]);
      return;
    }
    rowAtPlacing = rect;
    const zoom = zoomOf(toolbar);
    const size = measure.boxOf(toolbar);
    const { isMovedAside, left, side, top } = placeRowToolbar({
      covers,
      frameWidth: FRAME_WIDTH,
      obstacles: badgeAt,
      target: rect,
      toolbar: size,
      viewport,
    });
    toolbar.style.transform = `translate(${left / zoom}px, ${top / zoom}px)`;
    toolbar.style.borderRadius = isMovedAside ? RADIUS_ASIDE : RADIUS_BY_SIDE[side];
    placedAt = new DOMRect(left, top, size.width, size.height);
    placePluses(rect, [placedAt, ...badgeAt, ...covers]);
  };

  const placeAndTell = () => {
    place();
    placedListener?.();
  };

  placing.now = placeAndTell;

  const resizes =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedulePlacing);

  const enabledButtons = (): HTMLButtonElement[] =>
    hasToolbar ? [...toolbar.querySelectorAll<HTMLButtonElement>("button")].filter(isOffered) : [];

  const reachedByArrows = (): HTMLButtonElement[] =>
    [...enabledButtons(), plusBefore, plusAfter].filter(isOffered);

  const focusBeside = (step: -1 | 1) => {
    const buttons = reachedByArrows();
    const focused = buttons.indexOf(shadow.activeElement as HTMLButtonElement);
    buttons.at((focused + step) % buttons.length)?.focus();
  };

  const runAction = (event: MouseEvent) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    const action = button?.getAttribute(DATA_VE_ROW_ACTION_ATTR);
    if (!button || button.disabled || button.getAttribute(BUSY_ATTR) === "true") return;
    if (action === ROW_ACTIONS.addBefore || action === ROW_ACTIONS.addAfter) button.focus();
    if (action === ROW_ACTIONS.addBefore) actions?.add("before");
    if (action === ROW_ACTIONS.addAfter) actions?.add("after");
    if (action === ROW_ACTIONS.parent) actions?.selectParent();
    if (action === ROW_ACTIONS.up) actions?.move(-1);
    if (action === ROW_ACTIONS.down) actions?.move(1);
    if (action === ROW_ACTIONS.duplicate) actions?.duplicate();
    if (action === ROW_ACTIONS.visibility) actions?.setVisibility(hidesTheRow);
    if (action === ROW_ACTIONS.remove) {
      askToConfirm(true);
      buttonOf(ROW_ACTIONS.keepRow).focus();
    }
    if (action === ROW_ACTIONS.keepRow) {
      askToConfirm(false);
      buttonOf(ROW_ACTIONS.remove).focus();
    }
    if (action === ROW_ACTIONS.confirmRemoval) {
      askToConfirm(false);
      actions?.remove();
    }
  };

  const followKeys = (event: KeyboardEvent) => {
    if (plusBefore.getAttribute(BUSY_ATTR) === "true") {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key === NEXT_KEY || event.key === PREVIOUS_KEY) {
      event.preventDefault();
      focusBeside(event.key === NEXT_KEY ? 1 : -1);
      return;
    }
    if (event.key !== LEAVE_KEY) return;
    event.preventDefault();
    event.stopPropagation();
    if (confirmation.hidden) {
      actions?.leave();
      return;
    }
    askToConfirm(false);
    buttonOf(ROW_ACTIONS.remove).focus();
  };

  for (const plus of [plusBefore, plusAfter]) {
    plus.addEventListener("pointerenter", () => actions?.prepareAdd?.());
    plus.addEventListener("focus", () => actions?.prepareAdd?.());
  }
  shadow.addEventListener("click", runAction as EventListener);
  shadow.addEventListener("keydown", followKeys as EventListener);
  window.addEventListener("scroll", placeAnew, { capture: true, passive: true });
  window.addEventListener("resize", placeAnew, { passive: true });

  place();

  const watch = (root: HTMLElement | null) => {
    if (shownRoot) resizes?.unobserve(shownRoot);
    if (root !== shownRoot) {
      avoidedForTheRow = [];
      placedFor = null;
    }
    shownRoot = root;
    if (root) resizes?.observe(root);
  };

  return {
    dispose() {
      if (frameRequest !== 0) cancelAnimationFrame(frameRequest);
      resizes?.disconnect();
      badgeChanges.disconnect();
      shadow.removeEventListener("click", runAction as EventListener);
      shadow.removeEventListener("keydown", followKeys as EventListener);
      window.removeEventListener("scroll", placeAnew, true);
      window.removeEventListener("resize", placeAnew);
      host.remove();
    },
    focus() {
      reachedByArrows()[0]?.focus();
    },
    hide() {
      shownPluses = [];
      watch(null);
      askToConfirm(false);
      placeAndTell();
    },
    holds: (node) => node === host,
    setBusy(isBusy) {
      if (isBusy) toolbar.setAttribute("aria-busy", "true");
      else toolbar.removeAttribute("aria-busy");
    },
    rect: () => placedAt,
    followTheBadge(isPointerOnTheRow) {
      followsTheBadge = isPointerOnTheRow;
    },
    holdStill(isHeld) {
      isHeldStill = isHeld;
    },
    onPlaced(listener) {
      placedListener = listener;
    },
    placeAgain: schedulePlacing,
    taken: () => [...(placedAt ? [placedAt] : []), ...plusesAt, ...badgeAt],
    listen(listening) {
      actions = listening;
    },
    holdsFocus: () => shadow.activeElement !== null,
    showEmpty(root, hasParent) {
      translateMarkup(shadow, t);
      if (root !== shownRoot) watch(root);
      askToConfirm(false);
      hasToolbar = hasParent;
      for (const action of ACTIONS_OF_A_ROW) buttonOf(action).hidden = true;
      buttonOf(ROW_ACTIONS.visibility).hidden = true;
      frame.removeAttribute(DATA_VE_ROW_HIDDEN_FRAME_ATTR);
      showOwner(null);
      buttonOf(ROW_ACTIONS.parent).hidden = !hasParent;
      shownPluses = [{ button: plusBefore, edge: "middle" }];
      nameTheButton(plusBefore, t("rows.add"));
      placeAndTell();
    },
    show(root, state) {
      translateMarkup(shadow, t);
      const { add, down, duplicate, hasParent, isBesideItsRows = false, remove, up } = state;
      showVisibility(state);
      showOwner(state.owner ?? null);
      const heldFocus = shadow.activeElement !== null;
      hasToolbar = true;
      const [before, after] = edgesOfTheRows(root, isBesideItsRows);
      shownPluses = add
        ? [
            { button: plusBefore, edge: before },
            { button: plusAfter, edge: after },
          ]
        : [];
      nameTheButton(plusBefore, t(LABELS[ROW_ACTIONS.addBefore]));
      for (const action of ACTIONS_OF_A_ROW) buttonOf(action).hidden = false;
      if (root !== shownRoot) {
        askToConfirm(false);
        watch(root);
      }
      buttonOf(ROW_ACTIONS.parent).hidden = !hasParent;
      buttonOf(ROW_ACTIONS.up).disabled = !up;
      buttonOf(ROW_ACTIONS.down).disabled = !down;
      buttonOf(ROW_ACTIONS.duplicate).disabled = !duplicate;
      buttonOf(ROW_ACTIONS.remove).disabled = !remove;
      if (!remove) askToConfirm(false);
      placeAndTell();
      if (heldFocus && !reachedByArrows().includes(shadow.activeElement as HTMLButtonElement)) {
        reachedByArrows()[0]?.focus();
      }
    },
    waitToAdd,
  };
}
