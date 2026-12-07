import { DATA_VE_PATH_ATTR } from "../../shared/protocol.js";
import { DATA_VE_LAYER_ATTR, DATA_VE_TARGET_ATTR } from "./constants.js";
import { hidesItsContent, hidesItsText, isAtMostAPixel, isSqueezedToAPixel } from "./drawnText.js";
import {
  PSEUDO_ELEMENTS,
  isVisibleColor,
  paints,
  paintsAnImageOfItsOwn,
  pseudoElementPaints,
} from "./paint.js";

export const DATA_VE_COVER_ATTR = "data-ve-cover";

export type Point = { x: number; y: number };

export interface Measure {
  boxOf(element: Element): DOMRect;
  rectsOf(node: Node): readonly DOMRect[] | null;
  measuresText(doc: Document): boolean;
  styleOf(element: Element, pseudo?: string): CSSStyleDeclaration | null;
  paintedAt(point: Point, doc: Document): readonly Element[];
  coversIn(doc: Document): readonly Element[];
}

const rangesOfDocuments = new WeakMap<Document, Range>();

const rangeIn = (doc: Document): Range => {
  const range = rangesOfDocuments.get(doc) ?? doc.createRange();
  rangesOfDocuments.set(doc, range);
  return range;
};

const documentOf = (node: Node): Document => node.ownerDocument ?? (node as Document);

export const liveMeasure: Measure = {
  boxOf: (element) => element.getBoundingClientRect(),
  coversIn: (doc) => [...doc.querySelectorAll(`[${DATA_VE_COVER_ATTR}]`)],
  measuresText: (doc) => typeof doc.createRange().getClientRects === "function",
  paintedAt: ({ x, y }, doc) =>
    typeof doc.elementsFromPoint === "function" ? doc.elementsFromPoint(x, y) : [],
  rectsOf(node) {
    const range = rangeIn(documentOf(node));
    range.selectNodeContents(node);
    if (typeof range.getClientRects !== "function") return null;
    return [...range.getClientRects()];
  },
  styleOf(element, pseudo) {
    const view = element.ownerDocument.defaultView;
    if (!view) return null;
    return pseudo === undefined
      ? view.getComputedStyle(element)
      : view.getComputedStyle(element, pseudo);
  },
};

export const pointOf = (event: MouseEvent): Point => ({ x: event.clientX, y: event.clientY });

export const holds = ({ bottom, height, left, right, top, width }: DOMRect, { x, y }: Point) =>
  width > 0 && height > 0 && x >= left && x <= right && y >= top && y <= bottom;

export const isWithin = (rect: DOMRect, box: DOMRect): boolean =>
  rect.left >= box.left &&
  rect.right <= box.right &&
  rect.top >= box.top &&
  rect.bottom <= box.bottom;

export const grownBy = (margin: number, { height, left, top, width }: DOMRect): DOMRect =>
  new DOMRect(left - margin, top - margin, width + margin * 2, height + margin * 2);

export const hasArea = ({ height, width }: DOMRect): boolean => width > 0 && height > 0;

const isDrawn = ({ height, width }: DOMRect): boolean => width > 0 || height > 0;

const isBlank = (node: Node): boolean =>
  node.nodeType === Node.COMMENT_NODE ||
  (node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim() === "");

const onlyElementOf = (parent: Element): Element | null => {
  const [only, ...others] = [...parent.childNodes].filter((node) => !isBlank(node));
  return only instanceof Element && others.length === 0 ? only : null;
};

const isFieldOfItsOwn = (element: Element): boolean =>
  element.hasAttribute(DATA_VE_TARGET_ATTR) || element.hasAttribute(DATA_VE_PATH_ATTR);

const widerAreaOf = (area: HTMLElement): HTMLElement | null => {
  const parent = area.parentElement;
  if (!parent || parent === area.ownerDocument.body || isFieldOfItsOwn(parent)) return null;
  return onlyElementOf(parent) === area ? parent : null;
};

const INLINE = "inline";

export const areaOf = (target: HTMLElement, measure: Measure = liveMeasure): HTMLElement => {
  let area = target;
  while (measure.styleOf(area)?.display === INLINE) {
    const wider = widerAreaOf(area);
    if (!wider) return area;
    area = wider;
  }
  return area;
};

export const targetWithArea = (
  area: Element,
  measure: Measure = liveMeasure
): HTMLElement | null => {
  let inside: Element | null = onlyElementOf(area);
  while (inside && !inside.hasAttribute(DATA_VE_TARGET_ATTR)) inside = onlyElementOf(inside);
  return inside instanceof HTMLElement && areaOf(inside, measure) === area ? inside : null;
};

const CLIPPING_OVERFLOWS: ReadonlySet<string> = new Set(["auto", "clip", "hidden", "scroll"]);

const PAINT_CONTAINMENTS: ReadonlySet<string> = new Set(["paint", "strict", "content"]);

const containsItsPaint = (style: CSSStyleDeclaration): boolean =>
  (style.contain ?? "").split(/\s+/u).some((value) => PAINT_CONTAINMENTS.has(value));

const BOXES_THAT_CLIP_NOTHING: ReadonlySet<string> = new Set(["contents", "inline"]);

const passesItsOverflowOn = (element: Element): boolean => {
  const doc = element.ownerDocument;
  return element === doc.body || element === doc.documentElement;
};

const clipsItsContent = (element: Element, measure: Measure = liveMeasure): boolean => {
  if (passesItsOverflowOn(element)) return false;
  const style = measure.styleOf(element) ?? undefined;
  return (
    style !== undefined &&
    !BOXES_THAT_CLIP_NOTHING.has(style.display) &&
    (CLIPPING_OVERFLOWS.has(style.overflowX) ||
      CLIPPING_OVERFLOWS.has(style.overflowY) ||
      containsItsPaint(style))
  );
};

const squeezesItsContent = (element: Element, measure: Measure): boolean =>
  clipsItsContent(element, measure) && isSqueezedToAPixel(measure.boxOf(element));

const hasLettersTooSmall = (textNode: Text, measure: Measure): boolean => {
  const rects = measure.rectsOf(textNode);
  return rects !== null && rects.length > 0 && rects.every(isAtMostAPixel);
};

const isDrawnText = (
  textNode: Text,
  target: Element,
  boundary: Element,
  measure: Measure
): boolean => {
  const parent = textNode.parentElement;
  const styleOf = (element: Element) => measure.styleOf(element) as CSSStyleDeclaration;
  if (!parent || !textNode.ownerDocument.defaultView) return true;
  if (hidesItsText(styleOf(parent))) return false;
  let isInsideTarget = true;
  for (let element: Element | null = parent; element && boundary.contains(element); ) {
    if (hidesItsContent(styleOf(element))) return false;
    if (isInsideTarget && squeezesItsContent(element, measure)) return false;
    if (element === target) isInsideTarget = false;
    element = element.parentElement;
  }
  return !hasLettersTooSmall(textNode, measure);
};

const nearestClipOf = (from: Element | null, measure: Measure): DOMRect | null => {
  for (let element: Element | null = from; element; element = element.parentElement) {
    if (clipsItsContent(element, measure)) return measure.boxOf(element);
  }
  return null;
};

const overlapOf = (one: DOMRect, other: DOMRect): DOMRect => {
  const left = Math.max(one.left, other.left);
  const top = Math.max(one.top, other.top);
  const right = Math.min(one.right, other.right);
  const bottom = Math.min(one.bottom, other.bottom);
  return new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
};

const LEAST_SHOWN_SHARE_OF_A_LINE = 0.25;

const showsItsLetters = (shown: DOMRect, line: DOMRect): boolean =>
  hasArea(shown) && shown.height >= line.height * LEAST_SHOWN_SHARE_OF_A_LINE;

const shownRectsOfText = (text: Text, rects: readonly DOMRect[], measure: Measure): DOMRect[] => {
  const clip = nearestClipOf(text.parentElement, measure);
  if (!clip) return [...rects];
  return rects.flatMap((line) => {
    const shown = overlapOf(line, clip);
    return showsItsLetters(shown, line) ? [shown] : [];
  });
};

function* textsIn(target: HTMLElement): Generator<Text> {
  const walker = target.ownerDocument.createTreeWalker(target, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    if (!isBlank(walker.currentNode)) yield walker.currentNode as Text;
  }
}

const holdsText = (target: HTMLElement): boolean => !textsIn(target).next().done;

const textRectsPastTheBoxOf = (target: HTMLElement, box: DOMRect, measure: Measure) => {
  if (!holdsText(target)) return [];
  const rects = (measure.rectsOf(target) ?? []).filter(isDrawn);
  if (rects.every((rect) => isWithin(rect, box))) return [];
  return [...textsIn(target)].flatMap((text) =>
    shownRectsOfText(text, (measure.rectsOf(text) ?? []).filter(isDrawn), measure)
  );
};

const unionOf = ([first, ...rest]: readonly DOMRect[]): DOMRect => {
  let { bottom, left, right, top } = first as DOMRect;
  for (const rect of rest) {
    bottom = Math.max(bottom, rect.bottom);
    left = Math.min(left, rect.left);
    right = Math.max(right, rect.right);
    top = Math.min(top, rect.top);
  }
  return new DOMRect(left, top, right - left, bottom - top);
};

export const rectOf = (target: HTMLElement, measure: Measure = liveMeasure): DOMRect => {
  const box = measure.boxOf(areaOf(target, measure));
  const drawn = [box, ...textRectsPastTheBoxOf(target, box, measure)].filter(isDrawn);
  return drawn.length === 0 ? box : unionOf(drawn);
};

const MAX_MEASURED_DESCENDANTS = 64;

const boxOfWhatItHolds = (target: HTMLElement, measure: Measure): DOMRect | null => {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  const descendants = areaOf(target, measure).querySelectorAll("*");
  const count = Math.min(descendants.length, MAX_MEASURED_DESCENDANTS);
  for (let index = 0; index < count; index += 1) {
    const rect = measure.boxOf(descendants[index] as Element);
    if (rect.width === 0 || rect.height === 0) continue;
    left = Math.min(left, rect.left);
    top = Math.min(top, rect.top);
    right = Math.max(right, rect.right);
    bottom = Math.max(bottom, rect.bottom);
  }
  return left === Infinity ? null : new DOMRect(left, top, right - left, bottom - top);
};

const boxOfTarget = (target: HTMLElement, measure: Measure): DOMRect => {
  const own = rectOf(target, measure);
  if (own.width > 0 && own.height > 0) return own;
  return boxOfWhatItHolds(target, measure) ?? own;
};

const isOutside = (target: Element) => (cover: Element) =>
  !cover.contains(target) && !target.contains(cover);

const PINNED_POSITIONS: ReadonlySet<string> = new Set(["fixed", "sticky"]);

const PROBE_INSET_PX = 12;

const MAX_PROBES = 4;

export const isOfTheOverlay = (element: Element): boolean =>
  element.closest(`[${DATA_VE_LAYER_ATTR}]`) !== null;

const pinnedAncestorOf = (element: Element, measure: Measure): Element | null => {
  if (!element.ownerDocument.defaultView) return null;
  for (let at: Element | null = element; at; at = at.parentElement) {
    if (PINNED_POSITIONS.has(measure.styleOf(at)?.position ?? "")) return at;
  }
  return null;
};

const pinnedCoversOver = (target: HTMLElement, rect: DOMRect, measure: Measure): DOMRect[] => {
  const covers: DOMRect[] = [];
  for (const x of [rect.left + PROBE_INSET_PX, rect.right - PROBE_INSET_PX]) {
    let y = Math.max(rect.top, 0) + PROBE_INSET_PX;
    for (let probe = 0; probe < MAX_PROBES && y < rect.bottom; probe += 1) {
      const topmost = measure
        .paintedAt({ x, y }, target.ownerDocument)
        .find((element) => !isOfTheOverlay(element));
      if (!topmost || target.contains(topmost) || topmost.contains(target)) break;
      const pinned = pinnedAncestorOf(topmost, measure);
      if (!pinned || pinned.contains(target)) break;
      const box = measure.boxOf(pinned);
      covers.push(box);
      y = box.bottom + PROBE_INSET_PX;
    }
  }
  return covers;
};

export const isPinned = (element: Element, measure: Measure): boolean =>
  pinnedAncestorOf(element, measure) !== null;

const MEDIA = "audio, canvas, iframe, img, object, picture, svg, video";

const holdsContent = (element: Element): boolean =>
  (element.textContent ?? "").trim() !== "" ||
  element.matches(MEDIA) ||
  element.querySelector(MEDIA) !== null;

const mediaOf = (control: Element): Element[] =>
  control.matches(MEDIA) ? [control] : Array.from(control.querySelectorAll(MEDIA));

const drawnTextRectsOf = (control: Element, measure: Measure): readonly DOMRect[] => {
  const doc = control.ownerDocument;
  const texts = doc.createTreeWalker(control, NodeFilter.SHOW_TEXT);
  if (!measure.measuresText(doc)) return [];
  const rects: DOMRect[] = [];
  while (texts.nextNode()) {
    const text = texts.currentNode as Text;
    if (!isDrawnText(text, control, control, measure)) continue;
    rects.push(...(measure.rectsOf(text) ?? []));
  }
  return rects;
};

type TextRectsOf = (element: Element) => readonly DOMRect[];

type Measuring = { measure: Measure; textRectsOf: TextRectsOf };

const drawsTextAt = (control: Element, point: Point, textRectsOf: TextRectsOf): boolean =>
  textRectsOf(control).some((rect) => holds(rect, point));

const paintsItself = (control: Element, measure: Measure): boolean => {
  const style = measure.styleOf(control);
  if (!style) return false;
  return (
    paints(style) ||
    PSEUDO_ELEMENTS.some((pseudo) =>
      pseudoElementPaints(measure.styleOf(control, pseudo) as CSSStyleDeclaration)
    )
  );
};

const drawsAt = (control: Element, point: Point, { measure, textRectsOf }: Measuring): boolean =>
  (paintsItself(control, measure) && holds(measure.boxOf(control), point)) ||
  mediaOf(control).some((media) => holds(measure.boxOf(media), point)) ||
  drawsTextAt(control, point, textRectsOf);

const showsAnImageOfItsOwn = (element: Element, measure: Measure): boolean => {
  const style = measure.styleOf(element);
  return style !== null && paintsAnImageOfItsOwn(style);
};

const EDGE_TOLERANCE_PX = 1;

const liesWithin = (inner: DOMRect, outer: DOMRect): boolean =>
  isWithin(inner, grownBy(EDGE_TOLERANCE_PX, outer));

const coversWithAColourAt = (
  layer: Element,
  point: Point,
  target: HTMLElement,
  measure: Measure
): boolean => {
  const style = measure.styleOf(layer);
  if (!style || !isVisibleColor(style.backgroundColor)) return false;
  const box = measure.boxOf(layer);
  if (!holds(box, point)) return false;
  return isPinned(layer, measure) || !liesWithin(box, rectOf(target, measure));
};

const drawsContentAt = (
  element: Element,
  point: Point,
  { measure, textRectsOf }: Measuring
): boolean =>
  (showsAnImageOfItsOwn(element, measure) && holds(measure.boxOf(element), point)) ||
  mediaOf(element).some((media) => holds(measure.boxOf(media), point)) ||
  (measure.measuresText(element.ownerDocument)
    ? drawsTextAt(element, point, textRectsOf)
    : holdsContent(element));

const layersAbove = (element: Element, target: HTMLElement): Element[] => {
  const layers: Element[] = [];
  for (let at: Element | null = element; at && !at.contains(target); at = at.parentElement) {
    layers.push(at);
  }
  return layers;
};

const POSITIONED: ReadonlySet<string> = new Set(["absolute", "fixed", "relative", "sticky"]);

type Stacking = readonly [zIndex: number, isPositioned: number];

const commonAncestorOf = (one: Element, other: Element): Element | null => {
  let ancestor = one.parentElement;
  while (ancestor && !ancestor.contains(other)) ancestor = ancestor.parentElement;
  return ancestor;
};

const STACKING_POSITIONS: ReadonlySet<string> = new Set(["fixed", "sticky"]);
const FLEX_OR_GRID = /(?:flex|grid)$/u;
const STACKING_WILL_CHANGE = /transform|opacity|filter|isolation|perspective|z-index|position/u;
const STACKING_CONTAIN = /layout|paint|strict|content/u;
const AUTO = "auto";
const NONE = "none";
const ISOLATE = "isolate";
const NORMAL = "normal";
const SIZE_CONTAINER = /size/u;
const STACKING_WHEN_SET = ["clip-path", "mask-image", "backdrop-filter"] as const;

const isSet = (value: string): boolean => value !== "" && value !== NONE;

const isBlended = (value: string): boolean => value !== "" && value !== NORMAL;

const createsStackingContext = (style: CSSStyleDeclaration, parent: CSSStyleDeclaration | null) =>
  (style.zIndex !== AUTO &&
    (POSITIONED.has(style.position) || FLEX_OR_GRID.test(parent?.display ?? ""))) ||
  STACKING_POSITIONS.has(style.position) ||
  Number.parseFloat(style.opacity) < 1 ||
  isSet(style.transform) ||
  isSet(style.filter) ||
  style.isolation === ISOLATE ||
  STACKING_WILL_CHANGE.test(style.willChange) ||
  STACKING_CONTAIN.test(style.contain) ||
  STACKING_WHEN_SET.some((property) => isSet(style.getPropertyValue(property))) ||
  isBlended(style.getPropertyValue("mix-blend-mode")) ||
  SIZE_CONTAINER.test(style.getPropertyValue("container-type"));

const stackingOf = (element: Element, below: Element | null, measure: Measure): Stacking => {
  if (!element.ownerDocument.defaultView) return [0, 0];
  let stacking: Stacking = [0, 0];
  for (let current: Element | null = element; current && current !== below; ) {
    const style = measure.styleOf(current) as CSSStyleDeclaration;
    const parent = current.parentElement ? measure.styleOf(current.parentElement) : null;
    if (createsStackingContext(style, parent)) {
      stacking = [Number.parseInt(style.zIndex, 10) || 0, 1];
    } else if (POSITIONED.has(style.position)) {
      stacking = [stacking[0], 1];
    }
    current = current.parentElement;
  }
  return stacking;
};

const stackedAbove = (one: Element, other: Element, measure: Measure): number => {
  const below = commonAncestorOf(one, other);
  const [oneZIndex, oneIsPositioned] = stackingOf(one, below, measure);
  const [otherZIndex, otherIsPositioned] = stackingOf(other, below, measure);
  return oneZIndex - otherZIndex || oneIsPositioned - otherIsPositioned;
};

const isAfter = (one: Element, other: Element): boolean =>
  (other.compareDocumentPosition(one) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

const isStackedOver = (target: HTMLElement, layer: Element, measure: Measure): boolean => {
  const stacking = stackedAbove(target, layer, measure);
  return stacking > 0 || (stacking === 0 && isAfter(target, layer));
};

const isPassedThrough = (
  element: Element,
  target: HTMLElement,
  point: Point,
  measuring: Measuring
): boolean =>
  element.contains(target) ||
  (!drawsContentAt(element, point, measuring) &&
    !layersAbove(element, target).some((layer) =>
      coversWithAColourAt(layer, point, target, measuring.measure)
    )) ||
  isStackedOver(target, element, measuring.measure);

const pinnedLayersDrawnOver = (
  target: HTMLElement,
  rect: DOMRect,
  measuring: Measuring
): DOMRect[] => {
  const { measure } = measuring;
  const layers = new Map<Element, DOMRect>();
  const y = rect.top + rect.height / 2;
  const xs = [rect.left + PROBE_INSET_PX, rect.left + rect.width / 2, rect.right - PROBE_INSET_PX];
  for (const x of xs) {
    const point = { x, y };
    const topmost = measure
      .paintedAt(point, target.ownerDocument)
      .find((element) => !isOfTheOverlay(element));
    if (!topmost || target.contains(topmost) || topmost.contains(target)) continue;
    const pinned = pinnedAncestorOf(topmost, measure);
    if (!pinned || pinned.contains(target) || layers.has(pinned)) continue;
    if (!isPassedThrough(topmost, target, point, measuring)) {
      layers.set(pinned, measure.boxOf(pinned));
    }
  }
  return [...layers.values()];
};

const topmostOf = (
  hits: readonly HTMLElement[],
  point: Point,
  measure: Measure
): HTMLElement | null => {
  const [first, ...rest] = hits;
  if (!first || rest.length === 0) return first ?? null;
  const painted = measure.paintedAt(point, first.ownerDocument);
  const depthOf = (hit: HTMLElement) => painted.findIndex((element) => hit.contains(element));
  return hits.reduce((top, hit) => {
    const [hitDepth, topDepth] = [depthOf(hit), depthOf(top)];
    if (hitDepth === topDepth) return isAfter(hit, top) ? hit : top;
    if (hitDepth !== -1 && topDepth !== -1) return hitDepth < topDepth ? hit : top;
    const stacking = stackedAbove(hit, top, measure);
    if (stacking !== 0) return stacking > 0 ? hit : top;
    return hitDepth === -1 ? top : hit;
  });
};

export interface TargetGeometry {
  boxOf(target: HTMLElement): DOMRect;
  visibleAreaOf(rect: DOMRect, target: Element): DOMRect;
  isClippedAway(target: HTMLElement): boolean;
  shownTextRectsOf(target: HTMLElement, texts: readonly Text[]): DOMRect[];
  coversOutside(target: HTMLElement): DOMRect[];
  coversOver(target: HTMLElement): DOMRect[];
  coversBeneathFrame(target: HTMLElement): DOMRect[];
  topmostAt(hits: readonly HTMLElement[], point: Point): HTMLElement | null;
  isDrawnText(text: Text, target: Element, boundary: Element): boolean;
  drawsAt(control: Element, point: Point): boolean;
  isPassedThrough(element: Element, target: HTMLElement, point: Point): boolean;
}

export const measureTargets = (
  root: Element | null,
  measure: Measure = liveMeasure
): TargetGeometry => {
  const boxes = new Map<HTMLElement, DOMRect>();
  const clips = new Map<Element, DOMRect | null>();
  const coversOfDocuments = new Map<Document, ReadonlyMap<Element, DOMRect>>();
  const drawnTextRects = new Map<Element, readonly DOMRect[]>();

  const boxOf = (target: HTMLElement): DOMRect => {
    const known = boxes.get(target);
    if (known) return known;
    const box = boxOfTarget(target, measure);
    boxes.set(target, box);
    return box;
  };

  const clipOf = (element: Element): DOMRect | null => {
    if (clips.has(element)) return clips.get(element) ?? null;
    const clip = clipsItsContent(element, measure) ? measure.boxOf(element) : null;
    clips.set(element, clip);
    return clip;
  };

  const visibleAreaOf = (rect: DOMRect, target: Element): DOMRect => {
    let visible = rect;
    for (
      let element = target.parentElement;
      element && hasArea(visible);
      element = element === root ? null : element.parentElement
    ) {
      const clip = clipOf(element);
      if (clip) visible = overlapOf(visible, clip);
    }
    return visible;
  };

  const coversIn = (doc: Document): ReadonlyMap<Element, DOMRect> => {
    const known = coversOfDocuments.get(doc);
    if (known) return known;
    const found = new Map<Element, DOMRect>();
    for (const cover of measure.coversIn(doc)) {
      const rect = measure.boxOf(cover);
      if (rect.width > 0 && rect.height > 0) found.set(cover, rect);
    }
    coversOfDocuments.set(doc, found);
    return found;
  };

  const textRectsOf = (element: Element): readonly DOMRect[] => {
    const known = drawnTextRects.get(element);
    if (known) return known;
    const rects = drawnTextRectsOf(element, measure);
    drawnTextRects.set(element, rects);
    return rects;
  };
  const measuring: Measuring = { measure, textRectsOf };

  const coversOutside = (target: HTMLElement): DOMRect[] =>
    [...coversIn(target.ownerDocument)]
      .filter(([cover]) => isOutside(target)(cover))
      .map(([, rect]) => rect);

  return {
    boxOf,
    coversOutside,
    drawsAt: (control, point) => drawsAt(control, point, measuring),
    isDrawnText: (text, target, boundary) => isDrawnText(text, target, boundary, measure),
    isPassedThrough: (element, target, point) => isPassedThrough(element, target, point, measuring),
    coversBeneathFrame: (target) => [
      ...coversOutside(target),
      ...pinnedLayersDrawnOver(target, boxOf(target), measuring),
    ],
    coversOver: (target) => [
      ...coversOutside(target),
      ...pinnedCoversOver(target, boxOf(target), measure),
    ],
    isClippedAway(target) {
      const box = boxOf(target);
      return hasArea(box) && !hasArea(visibleAreaOf(box, target));
    },
    shownTextRectsOf(target, texts) {
      if (!measure.measuresText(target.ownerDocument)) return [];
      return texts.flatMap((text) =>
        text.isConnected
          ? shownRectsOfText(text, (measure.rectsOf(text) ?? []).filter(hasArea), measure)
          : []
      );
    },
    topmostAt: (hits, point) => topmostOf(hits, point, measure),
    visibleAreaOf,
  };
};

type GeometryOfAFrame = (() => TargetGeometry) & { dispose(): void };

export const geometryOncePerFrame = (measureNow: () => TargetGeometry): GeometryOfAFrame => {
  let geometry: TargetGeometry | null = null;
  let frameRequest = 0;
  const forget = () => {
    geometry = null;
    frameRequest = 0;
  };
  const geometryOfThisFrame = () => {
    if (geometry) return geometry;
    geometry = measureNow();
    frameRequest = requestAnimationFrame(forget);
    return geometry;
  };
  return Object.assign(geometryOfThisFrame, {
    dispose() {
      if (frameRequest !== 0) cancelAnimationFrame(frameRequest);
      forget();
    },
  });
};
