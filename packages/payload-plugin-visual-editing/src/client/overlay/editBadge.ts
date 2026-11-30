import {
  ACTION_HIDDEN_DISPLAY,
  ACTION_INSET_PX,
  ACTION_SHOWN_DISPLAY,
  ACTION_STYLES,
  DATA_VE_ACTION_ATTR,
  DATA_VE_FOR_ATTR,
  DATA_VE_LAYER_ATTR,
  DATA_VE_OWNER_ATTR,
  DATA_VE_TARGET_ATTR,
  LABEL_CLASS,
  LABEL_ICON_SVG,
  LABEL_STYLES,
  FRAME_ACTIVE_BORDER,
  FRAME_ACTIVE_WIDTH,
  FRAME_RADIUS,
  OWNER_SHOWN_DISPLAY,
  OWNER_STYLES,
} from "./constants.js";
import type { VeDocument } from "../../shared/protocol.js";
import { measureCovers } from "./covers.js";
import { boxOfTarget, placeFrame } from "./frameLayer.js";
import { rectInZoomOf, zoomOf } from "./zoom.js";

type EditBadgeConfig = {
  href: string;
  clickHandler: (event: MouseEvent) => void;
  document?: VeDocument;
};

export type OwnerOf = (document: VeDocument) => string | null;

const noOwner: OwnerOf = () => null;

export type BadgeAction = {
  label: string;
  run: (openField: () => void) => void;
};

export type ActionOf = (target: HTMLElement) => BadgeAction | null;

export interface EditBadge {
  readonly labelElement: HTMLAnchorElement;
  readonly actionElement: HTMLButtonElement;
  show(target: HTMLElement, config: EditBadgeConfig, action?: BadgeAction | null): void;
  hide(): void;
  reposition(target: HTMLElement): void;
  dispose(): void;
}

type Box = Pick<DOMRect, "top" | "right" | "bottom" | "left">;
type Size = { width: number; height: number };

export type BadgeSide = "above" | "inside" | "below";

export type BadgePlacement = { left: number; top: number; side: BadgeSide };

const overlapsHorizontally = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right;

/**
 * The top of the part of the viewport where a badge over `target` can be seen: below every cover
 * (a sticky header, `data-ve-cover`) that is pinned to the top of the viewport above the target.
 */
const visibleTopFor = (target: Box, covers: readonly Box[]): number => {
  let top = 0;
  for (const cover of [...covers].sort((a, b) => a.top - b.top)) {
    if (cover.top <= top + 1 && cover.bottom > top && overlapsHorizontally(cover, target)) {
      top = cover.bottom;
    }
  }
  return top;
};

/**
 * Where the badge goes, in viewport coordinates. It sits on the top right corner of the frame like
 * a tab when there is room above the frame. When a sticky header or the top of the viewport takes
 * that room (a heading right under the header, a tall image scrolled half out of view), it hangs
 * inside the visible part of the frame instead, and a frame too short for that gets it below.
 * The badge never leaves the viewport on the right.
 */
export const placeBadge = ({
  badge,
  covers,
  frameWidth,
  target,
  viewport,
}: {
  badge: Size;
  covers: readonly Box[];
  frameWidth: number;
  target: Box;
  viewport: Size;
}): BadgePlacement => {
  const frameTop = target.top - frameWidth;
  const frameBottom = target.bottom + frameWidth;
  const right = Math.min(target.right + frameWidth, viewport.width);
  const left = Math.max(0, right - badge.width);
  const visibleTop = visibleTopFor(target, covers);

  if (frameTop - badge.height >= visibleTop) {
    return { left, side: "above", top: frameTop - badge.height };
  }
  const insideTop = Math.max(frameTop, visibleTop);
  if (frameBottom - insideTop >= badge.height * 2) {
    return { left, side: "inside", top: Math.min(insideTop, frameBottom - badge.height) };
  }
  return { left, side: "below", top: frameBottom };
};

const RADIUS_BY_SIDE: Record<BadgeSide, string> = {
  above: "4px 4px 0 0",
  below: "0 0 4px 4px",
  inside: "0 0 0 4px",
};

const coversOutside = (target: HTMLElement): Box[] =>
  [...measureCovers()]
    .filter(([cover]) => !cover.contains(target) && !target.contains(cover))
    .map(([, rect]) => rect);

const insetInView = (start: number, size: number, actionSize: number, firstShown = 0): number => {
  const hiddenBeforeTheView = Math.max(0, firstShown - start);
  const lastInset = size - actionSize - ACTION_INSET_PX;
  return Math.max(ACTION_INSET_PX, Math.min(hiddenBeforeTheView + ACTION_INSET_PX, lastInset));
};

const PINNED_POSITIONS: ReadonlySet<string> = new Set(["fixed", "sticky"]);

const PROBE_INSET_PX = 12;

const MAX_PROBES = 4;

const isOfTheOverlay = (element: Element): boolean =>
  element.closest(`[${DATA_VE_LAYER_ATTR}]`) !== null;

const pinnedAncestorOf = (element: Element): Element | null => {
  const view = element.ownerDocument.defaultView;
  if (!view) return null;
  for (let at: Element | null = element; at; at = at.parentElement) {
    if (PINNED_POSITIONS.has(view.getComputedStyle(at).position)) return at;
  }
  return null;
};

const pinnedCoversOver = (target: HTMLElement, rect: DOMRect): Box[] => {
  const doc = target.ownerDocument;
  if (typeof doc.elementsFromPoint !== "function") return [];
  const covers: Box[] = [];
  for (const x of [rect.left + PROBE_INSET_PX, rect.right - PROBE_INSET_PX]) {
    let y = Math.max(rect.top, 0) + PROBE_INSET_PX;
    for (let probe = 0; probe < MAX_PROBES && y < rect.bottom; probe += 1) {
      const topmost = doc.elementsFromPoint(x, y).find((element) => !isOfTheOverlay(element));
      if (!topmost || target.contains(topmost) || topmost.contains(target)) break;
      const pinned = pinnedAncestorOf(topmost);
      if (!pinned || pinned.contains(target)) break;
      const box = pinned.getBoundingClientRect();
      covers.push(box);
      y = box.bottom + PROBE_INSET_PX;
    }
  }
  return covers;
};

const widthOfTheViewport = (): number => document.documentElement.clientWidth || window.innerWidth;

export function createEditBadge(ownerOf: OwnerOf = noOwner): EditBadge {
  const layer = document.createElement("div");
  layer.setAttribute(DATA_VE_LAYER_ATTR, "badge");
  Object.assign(layer.style, {
    position: "fixed",
    top: "0",
    left: "0",
    width: "0",
    height: "0",
    pointerEvents: "none",
    zIndex: "2147483647",
    visibility: "hidden",
  } as Partial<CSSStyleDeclaration>);

  // The anchor is the active frame. The badge is its sibling, not its child, so the clip that hides
  // the frame under a cover never hides the badge; `placeBadge` keeps the badge out of covers.
  const anchor = document.createElement("div");
  Object.assign(anchor.style, {
    position: "absolute",
    top: "0",
    left: "0",
    width: "0",
    height: "0",
    boxSizing: "border-box",
    border: FRAME_ACTIVE_BORDER,
    borderRadius: FRAME_RADIUS,
    borderTopRightRadius: "0",
    pointerEvents: "none",
    transform: "translate(0, 0)",
  } as Partial<CSSStyleDeclaration>);

  const label = document.createElement("a");
  label.innerHTML = `${LABEL_ICON_SVG}<span>Edit</span>`;
  const owner = document.createElement("span");
  owner.setAttribute(DATA_VE_OWNER_ATTR, "");
  Object.assign(owner.style, OWNER_STYLES);
  label.prepend(owner);
  label.className = LABEL_CLASS;
  label.target = "_blank";
  label.rel = "noopener noreferrer";
  Object.assign(label.style, LABEL_STYLES, { right: "auto", transform: "none" });

  const action = document.createElement("button");
  action.type = "button";
  action.setAttribute(DATA_VE_ACTION_ATTR, "");
  Object.assign(action.style, ACTION_STYLES);

  anchor.append(action);
  layer.append(anchor, label);
  document.body.append(layer);

  let currentClickHandler: ((event: MouseEvent) => void) | null = null;
  let offeredAction: BadgeAction | null = null;
  let openFieldOfTarget: ((event: MouseEvent) => void) | null = null;

  const nameOwner = (named: string | null) => {
    owner.textContent = named ?? "";
    owner.title = named ?? "";
    owner.style.display = named ? OWNER_SHOWN_DISPLAY : "none";
  };

  const offer = (offered: BadgeAction | null) => {
    offeredAction = offered;
    action.textContent = offered?.label ?? "";
    action.style.display = offered ? ACTION_SHOWN_DISPLAY : ACTION_HIDDEN_DISPLAY;
  };

  const runOfferedAction = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const openField = openFieldOfTarget;
    offeredAction?.run(() => openField?.(event));
  };
  action.addEventListener("click", runOfferedAction);

  const keepActionInView = ({ height, left, top, width }: DOMRect, firstShownTop: number) => {
    action.style.left = `${insetInView(left, width, action.offsetWidth)}px`;
    action.style.top = `${insetInView(top, height, action.offsetHeight, firstShownTop)}px`;
  };

  const reposition = (target: HTMLElement) => {
    placeFrame(anchor, target, FRAME_ACTIVE_WIDTH);
    const rect = boxOfTarget(target);
    const covers = [...coversOutside(target), ...pinnedCoversOver(target, rect)];
    const shownRect = rectInZoomOf(anchor, rect);
    const zoomOfTheAnchor = zoomOf(anchor);
    keepActionInView(shownRect, visibleTopFor(rect, covers) / zoomOfTheAnchor);
    const hidden = rect.width === 0 && rect.height === 0;
    label.style.display = hidden ? "none" : "inline-flex";
    if (hidden) return;
    // Placed in viewport pixels, as measured; a page with CSS zoom draws the layer zoomed too.
    const size = label.getBoundingClientRect();
    const { left, side, top } = placeBadge({
      badge: { height: size.height, width: size.width },
      covers,
      frameWidth: FRAME_ACTIVE_WIDTH,
      target: rect,
      viewport: { height: window.innerHeight, width: widthOfTheViewport() },
    });
    const zoom = zoomOf(label);
    label.style.transform = `translate(${left / zoom}px, ${top / zoom}px)`;
    label.style.borderRadius = RADIUS_BY_SIDE[side];
    anchor.style.borderTopRightRadius = side === "above" ? "0" : FRAME_RADIUS;
  };

  return {
    get labelElement() {
      return label;
    },
    get actionElement() {
      return action;
    },
    show(target, config, offered = null) {
      offer(offered);
      nameOwner(config.document ? ownerOf(config.document) : null);
      reposition(target);
      openFieldOfTarget = config.clickHandler;
      label.href = config.href;
      label.setAttribute(DATA_VE_FOR_ATTR, target.getAttribute(DATA_VE_TARGET_ATTR) ?? "");
      if (currentClickHandler) label.removeEventListener("click", currentClickHandler);
      label.addEventListener("click", config.clickHandler);
      currentClickHandler = config.clickHandler;
      layer.style.visibility = "visible";
    },
    hide() {
      layer.style.visibility = "hidden";
      offer(null);
      openFieldOfTarget = null;
      if (currentClickHandler) {
        label.removeEventListener("click", currentClickHandler);
        currentClickHandler = null;
      }
    },
    reposition,
    dispose() {
      if (currentClickHandler) {
        label.removeEventListener("click", currentClickHandler);
        currentClickHandler = null;
      }
      action.removeEventListener("click", runOfferedAction);
      layer.remove();
    },
  };
}
