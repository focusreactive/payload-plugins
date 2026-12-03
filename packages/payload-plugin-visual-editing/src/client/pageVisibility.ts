import { DATA_VE_LAYER_ATTR } from "./overlay/constants.js";
import { DATA_VE_COVER_ATTR } from "./overlay/targetGeometry.js";
import { DATA_VE_TOGGLE_ATTR } from "./toggle.js";

export type Bars = { top: DOMRect[]; bottom: DOMRect[]; topInset: number; bottomInset: number };

const WIDE_SHARE = 0.6;
const SHORT_SHARE = 0.4;
const EDGE_PX = 2;
const MIN_OPACITY = 0.05;
const POINT_INSET_PX = 2;

const isOfThePlugin = (element: Element): boolean =>
  element.closest(`[${DATA_VE_LAYER_ATTR}], [${DATA_VE_TOGGLE_ATTR}]`) !== null;

const isDrawn = ({ height, width }: DOMRect): boolean => width > 0 && height > 0;

const opacityOf = (style: CSSStyleDeclaration): number =>
  style.opacity === "" ? 1 : Number(style.opacity);

const isSeenInItself = (win: Window, element: Element): boolean => {
  const style = win.getComputedStyle(element);
  return (
    style.display !== "none" &&
    style.visibility !== "hidden" &&
    style.visibility !== "collapse" &&
    opacityOf(style) >= MIN_OPACITY
  );
};

type Edges = { top: number; right: number; bottom: number; left: number };

const intersect = (a: Edges, b: Edges): Edges | null => {
  const edges = {
    bottom: Math.min(a.bottom, b.bottom),
    left: Math.max(a.left, b.left),
    right: Math.min(a.right, b.right),
    top: Math.max(a.top, b.top),
  };
  return edges.right > edges.left && edges.bottom > edges.top ? edges : null;
};

const clipsItsContent = (style: CSSStyleDeclaration): boolean =>
  [style.overflow, style.overflowX, style.overflowY].some(
    (value) => value !== "" && value !== "visible"
  );

/**
 * The part of an element a visitor could see, ignoring what covers it: null when it is not displayed, is hidden,
 * has no opacity (also through an ancestor), has no size, or is clipped away by an ancestor that clips its content.
 * With `viewport` the part outside the window is left out too.
 */
export const visiblePartOf = (win: Window, element: Element, viewport: boolean): Edges | null => {
  const own = element.getBoundingClientRect();
  if (!isDrawn(own)) return null;
  let part: Edges | null = own;
  let opacity = 1;
  for (let at: Element | null = element; at && part; at = at.parentElement) {
    const style = win.getComputedStyle(at);
    if (style.display === "none") return null;
    if (at === element && (style.visibility === "hidden" || style.visibility === "collapse")) {
      return null;
    }
    opacity *= opacityOf(style);
    if (at !== element && clipsItsContent(style))
      part = intersect(part, at.getBoundingClientRect());
  }
  if (opacity < MIN_OPACITY) return null;
  return part && viewport
    ? intersect(part, { bottom: win.innerHeight, left: 0, right: win.innerWidth, top: 0 })
    : part;
};

const pinnedAncestorsOf = (win: Window, element: Element): Element[] => {
  const pinned: Element[] = [];
  for (
    let at: Element | null = element;
    at && at !== win.document.documentElement;
    at = at.parentElement
  ) {
    const { position } = win.getComputedStyle(at);
    if (position === "fixed" || position === "sticky") pinned.push(at);
  }
  return pinned;
};

/**
 * The bars the site pins to the top or the bottom edge of the window, which hide what is scrolled under them: the
 * elements marked `data-ve-cover`, and any `position: fixed` or `sticky` element found at the edge that spans most
 * of the width, is lower than 40% of the window and is seen. The layers of the plugin are never bars.
 */
export const pinnedBarsOf = (win: Window): Bars => {
  const doc = win.document;
  const { innerHeight: height, innerWidth: width } = win;
  const top: DOMRect[] = [];
  const bottom: DOMRect[] = [];
  const counted = new Set<Element>();

  const count = (element: Element) => {
    if (counted.has(element) || isOfThePlugin(element) || !isSeenInItself(win, element)) return;
    counted.add(element);
    const rect = element.getBoundingClientRect();
    if (!isDrawn(rect) || rect.width < width * WIDE_SHARE || rect.height >= height * SHORT_SHARE)
      return;
    if (rect.top <= EDGE_PX) top.push(rect);
    else if (rect.bottom >= height - EDGE_PX) bottom.push(rect);
  };

  for (const cover of doc.querySelectorAll(`[${DATA_VE_COVER_ATTR}]`)) count(cover);
  for (const x of [width * 0.25, width * 0.5, width * 0.75]) {
    for (const y of [EDGE_PX, height - EDGE_PX]) {
      for (const element of doc.elementsFromPoint?.(x, y) ?? []) {
        if (isOfThePlugin(element)) continue;
        for (const pinned of pinnedAncestorsOf(win, element)) count(pinned);
      }
    }
  }
  return {
    bottom,
    bottomInset: Math.max(0, ...bottom.map((rect) => height - rect.top)),
    top,
    topInset: Math.max(0, ...top.map((rect) => rect.bottom)),
  };
};

const isInside = ({ left, right, top, bottom }: DOMRect, x: number, y: number): boolean =>
  x >= left && x <= right && y >= top && y <= bottom;

/**
 * Whether a visitor sees the element where it is now: some part of it is in the window, clear of the pinned bars,
 * and at one of the centre and the corners of that part the page paints the element, or something inside it or
 * around it, and not an unrelated element on top. The layers of the plugin do not count as covering it.
 */
export const isSeenNow = (win: Window, element: Element, bars: Bars): boolean => {
  const part = visiblePartOf(win, element, true);
  if (!part) return false;
  const inset = POINT_INSET_PX;
  const points: [number, number][] = [
    [(part.left + part.right) / 2, (part.top + part.bottom) / 2],
    [part.left + inset, part.top + inset],
    [part.right - inset, part.top + inset],
    [part.left + inset, part.bottom - inset],
    [part.right - inset, part.bottom - inset],
  ];
  return points.some(([x, y]) => {
    if ([...bars.top, ...bars.bottom].some((bar) => isInside(bar, x, y))) return false;
    const top = (win.document.elementsFromPoint?.(x, y) ?? []).find((hit) => !isOfThePlugin(hit));
    return !top || top === element || element.contains(top) || top.contains(element);
  });
};
