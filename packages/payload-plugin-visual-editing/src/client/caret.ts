import { DATA_VE_LAYER_ATTR } from "./overlay/constants.js";

export type Point = { x: number; y: number };

export type TextPosition = { offset: number; isAtStart: boolean };

type CaretPosition = { offset: number; offsetNode: Node };

type TextRect = { textNode: Text; rect: DOMRect };

const RECT_INSET_PX = 1;

const HIT_TOLERANCE_PX = 2;

type DocumentWithCaretFromPoint = Document & {
  caretPositionFromPoint?: (x: number, y: number) => CaretPosition | null;
  caretRangeFromPoint?: (x: number, y: number) => Range | null;
};

export const textNodesIn = (element: Element): Text[] => {
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode as Text);
  return textNodes;
};

export const caretOffsetIn = (
  element: Element,
  texts: readonly Text[] = textNodesIn(element)
): number | null => {
  const selection = element.ownerDocument.getSelection();
  const focusNode = selection?.focusNode;
  if (!selection || !focusNode || !element.contains(focusNode)) return null;
  const textBeforeCaret = element.ownerDocument.createRange();
  textBeforeCaret.selectNodeContents(element);
  textBeforeCaret.setEnd(focusNode, selection.focusOffset);
  return texts
    .filter((textNode) => textBeforeCaret.intersectsNode(textNode))
    .reduce(
      (offset, textNode) =>
        offset + (textNode === focusNode ? selection.focusOffset : textNode.length),
      0
    );
};

export const placeCaret = (
  element: Element,
  offset: number,
  texts: readonly Text[] = textNodesIn(element)
): void => {
  const selection = element.ownerDocument.getSelection();
  if (!selection) return;
  let remaining = offset;
  for (const textNode of texts) {
    if (remaining <= textNode.length) {
      selection.collapse(textNode, remaining);
      return;
    }
    remaining -= textNode.length;
  }
  const last = texts.at(-1);
  if (last) selection.collapse(last, last.length);
  else selection.collapse(element, 0);
};

const rawCaretAtPoint = (
  doc: DocumentWithCaretFromPoint,
  { x, y }: Point
): CaretPosition | null => {
  const position = doc.caretPositionFromPoint?.(x, y);
  if (position) return position;
  const range = doc.caretRangeFromPoint?.(x, y);
  return range ? { offset: range.startOffset, offsetNode: range.startContainer } : null;
};

const POINTER_EVENTS = "pointer-events";

const letThrough = (element: HTMLElement, value: string): (() => void) => {
  const { style } = element;
  const before = [
    style.getPropertyValue(POINTER_EVENTS),
    style.getPropertyPriority(POINTER_EVENTS),
  ];
  style.setProperty(POINTER_EVENTS, value, "important");
  return () => {
    if (before[0]) style.setProperty(POINTER_EVENTS, before[0] as string, before[1] as string);
    else style.removeProperty(POINTER_EVENTS);
  };
};

const coversAbove = (doc: Document, { x, y }: Point, scope: Element): HTMLElement[] => {
  const covers: HTMLElement[] = [];
  for (const element of doc.elementsFromPoint?.(x, y) ?? []) {
    if (scope.contains(element)) break;
    // The layers of the plugin (the toolbar, the status) are not the page's: letting the pointer through them
    // would send a press on a toolbar button to the text beneath.
    if (element.closest(`[${DATA_VE_LAYER_ATTR}]`)) continue;
    if (element instanceof HTMLElement) covers.push(element);
  }
  return covers;
};

// A layer the page stretches over text (a `::before { inset: 0 }` of a link, a card overlay) takes the point,
// so the browser names the layer, not the text. The covers over the text let the pointer through for the
// moment of the question only, and the answer is the text's.
const caretAtPoint = (
  doc: DocumentWithCaretFromPoint,
  point: Point,
  scope?: Element
): CaretPosition | null => {
  const first = rawCaretAtPoint(doc, point);
  if (!scope || (first && scope.contains(first.offsetNode))) return first;
  const covers = coversAbove(doc, point, scope);
  if (covers.length === 0 || !(scope instanceof HTMLElement)) return first;
  const restores = [...covers.map((cover) => letThrough(cover, "none")), letThrough(scope, "auto")];
  try {
    return rawCaretAtPoint(doc, point) ?? first;
  } finally {
    for (const restore of restores.reverse()) restore();
  }
};

const commonAncestorOf = (texts: readonly Text[]): Element | undefined => {
  let ancestor = texts[0]?.parentElement ?? undefined;
  while (ancestor && !texts.every((text) => ancestor?.contains(text))) {
    ancestor = ancestor.parentElement ?? undefined;
  }
  return ancestor;
};

export type LengthOf = (text: Text) => number;

const lengthOfTheNode: LengthOf = (text) => text.length;

const positionIn = (
  texts: readonly Text[],
  textNode: Text,
  offset: number,
  lengthOf: LengthOf
): TextPosition => {
  const before = texts
    .slice(0, texts.indexOf(textNode))
    .reduce((length, text) => length + lengthOf(text), 0);
  return {
    isAtStart: offset === 0,
    offset: before + Math.min(offset, lengthOf(textNode)),
  };
};

const rectsOf = (textNode: Text): TextRect[] => {
  const range = textNode.ownerDocument.createRange();
  range.selectNodeContents(textNode);
  if (typeof range.getClientRects !== "function") return [];
  return [...range.getClientRects()].map((rect) => ({ rect, textNode }));
};

const within = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), Math.max(min, max));

// The inset keeps the point inside the rect: Chrome answers offset 0 for a point on the rect's right edge itself.
const pointIn = ({ bottom, left, right, top }: DOMRect, { x, y }: Point): Point => ({
  x: within(x, left + RECT_INSET_PX, right - RECT_INSET_PX),
  y: within(y, top + RECT_INSET_PX, bottom - RECT_INSET_PX),
});

const distanceTo = (rect: DOMRect, point: Point): number => {
  const nearest = pointIn(rect, point);
  return Math.hypot(nearest.x - point.x, nearest.y - point.y);
};

const nearestTextRect = (texts: readonly Text[], point: Point): TextRect | null => {
  let nearest: TextRect | null = null;
  for (const candidate of texts.flatMap(rectsOf)) {
    if (!nearest || distanceTo(candidate.rect, point) < distanceTo(nearest.rect, point)) {
      nearest = candidate;
    }
  }
  return nearest;
};

// In the padding beside the text, Chrome answers offset 0 of the text node whatever side the point is on, so the
// answer is the browser's only when the point is on the text; with no rects to check (no layout) it is trusted.
const isOnTheText = (textNode: Text, { x, y }: Point): boolean => {
  const rects = rectsOf(textNode);
  return (
    rects.length === 0 ||
    rects.some(
      ({ rect }) =>
        x >= rect.left - HIT_TOLERANCE_PX &&
        x <= rect.right + HIT_TOLERANCE_PX &&
        y >= rect.top - HIT_TOLERANCE_PX &&
        y <= rect.bottom + HIT_TOLERANCE_PX
    )
  );
};

export const textPositionAtPoint = (
  doc: Document,
  texts: readonly Text[],
  point: Point,
  lengthOf: LengthOf = lengthOfTheNode
): TextPosition | null => {
  const scope = commonAncestorOf(texts);
  const hit = caretAtPoint(doc, point, scope);
  if (hit && texts.includes(hit.offsetNode as Text) && isOnTheText(hit.offsetNode as Text, point)) {
    return positionIn(texts, hit.offsetNode as Text, hit.offset, lengthOf);
  }
  const nearest = nearestTextRect(texts, point);
  if (!nearest) return null;
  const { rect, textNode } = nearest;
  const nearby = caretAtPoint(doc, pointIn(rect, point), scope);
  if (nearby?.offsetNode === textNode) {
    return positionIn(texts, textNode, nearby.offset, lengthOf);
  }
  const isBeforeTheText = point.y < rect.top || (point.y <= rect.bottom && point.x < rect.left);
  return positionIn(texts, textNode, isBeforeTheText ? 0 : textNode.length, lengthOf);
};

const WHITESPACE = /\s/u;

const isLetter = (character: string): boolean => !WHITESPACE.test(character);

export const offsetOfTheSameText = (textBefore: string, text: string): number => {
  let letters = [...textBefore].filter(isLetter).length;
  let offset = 0;
  for (const character of text) {
    if (letters === 0) break;
    if (isLetter(character)) letters -= 1;
    offset += character.length;
  }
  if (isLetter(textBefore.at(-1) ?? "")) return offset;
  while (offset < text.length && !isLetter(text.charAt(offset))) offset += 1;
  return offset;
};

export const placeCaretAtPoint = (
  element: Element,
  point: Point,
  texts: readonly Text[] = textNodesIn(element)
): void => {
  const caret = caretAtPoint(element.ownerDocument, point, element);
  const selection = element.ownerDocument.getSelection();
  if (
    caret &&
    selection &&
    texts.includes(caret.offsetNode as Text) &&
    isOnTheText(caret.offsetNode as Text, point)
  ) {
    selection.collapse(caret.offsetNode, caret.offset);
    return;
  }
  const nearest = textPositionAtPoint(element.ownerDocument, texts, point);
  placeCaret(
    element,
    nearest?.offset ?? texts.reduce((length, textNode) => length + textNode.length, 0),
    texts
  );
};

const MOVE_EVENT = "pointermove";

// While `element` is edited, a layer stretched over it by the page (see `caretAtPoint`) would take every press
// meant for its text: the caret could not be put in the middle of a line, and a drag would start the drag of the
// layer's link. The pointer is let through those layers while it is over the element.
export const letPointerThroughCovers = (element: HTMLElement): (() => void) => {
  const doc = element.ownerDocument;
  let held = new Map<HTMLElement, () => void>();
  const releaseAll = () => {
    for (const restore of held.values()) restore();
    held = new Map();
  };
  const follow = (event: PointerEvent) => {
    const rect = element.getBoundingClientRect();
    const isOver =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom;
    if (!isOver) {
      releaseAll();
      return;
    }
    const covers = coversAbove(doc, { x: event.clientX, y: event.clientY }, element);
    for (const cover of covers) {
      if (!held.has(cover)) held.set(cover, letThrough(cover, "none"));
    }
  };
  doc.addEventListener(MOVE_EVENT, follow as EventListener, true);
  return () => {
    doc.removeEventListener(MOVE_EVENT, follow as EventListener, true);
    releaseAll();
  };
};
