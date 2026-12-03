import type { PlainObject } from "../shared/plainObject.js";
import type { TargetMark } from "./overlay/constants.js";
import type { VisualEditingMode } from "./visualEditingMode.js";

import { blockKeysToTry, keyIsInside } from "../shared/blockKey.js";
import { readEditedField } from "../shared/fieldEdit.js";
import {
  DATA_VE_COLLECTION_ATTR,
  DATA_VE_DOC_ID_ATTR,
  DATA_VE_KEY_ATTR,
  DATA_VE_KIND_ATTR,
  VE_FOCUS_BLOCK_TYPE,
} from "../shared/protocol.js";
import { hearTheAdmin } from "./adminWindow.js";
import {
  activeBorderOf,
  DATA_VE_LAYER_ATTR,
  DATA_VE_MARK_ATTR,
  FRAME_ACTIVE_WIDTH,
  FRAME_RADIUS,
} from "./overlay/constants.js";
import { placeFrame } from "./overlay/frameLayer.js";
import { DATA_VE_COVER_ATTR } from "./overlay/targetGeometry.js";

const MARGIN_PX = 16;
const FRAME_SHOWN_MS = 1200;
const FRAME_FADE_MS = 1200;
// A smooth scroll has no end event everywhere: the frame follows `scrollend`, or a pause where it is missing.
const SCROLL_PAUSE_MS = 700;
const EDITED = "[contenteditable='true'], [contenteditable='']";
const MARKS: ReadonlySet<string> = new Set(["inline", "admin", "global"]);

const isReducedMotion = (win: Window): boolean =>
  win.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

type Box = { top: number; bottom: number; left: number; right: number };

const isDrawn = ({ height, width }: DOMRect): boolean => width > 0 || height > 0;

const isShown = (element: Element): boolean => isDrawn(element.getBoundingClientRect());

const unionOf = (elements: readonly Element[]): Box | null => {
  const drawn = elements.map((element) => element.getBoundingClientRect()).filter(isDrawn);
  if (drawn.length === 0) return null;
  return {
    bottom: Math.max(...drawn.map((rect) => rect.bottom)),
    left: Math.min(...drawn.map((rect) => rect.left)),
    right: Math.max(...drawn.map((rect) => rect.right)),
    top: Math.min(...drawn.map((rect) => rect.top)),
  };
};

const markedOf = (
  doc: Document,
  message: PlainObject
): { key: string; scope: string; marked: Element[] } | null => {
  const asked = readEditedField(message);
  if (!asked) return null;
  const marked = [...doc.querySelectorAll(`[${DATA_VE_KEY_ATTR}]`)].filter(
    (element) =>
      element.getAttribute(DATA_VE_COLLECTION_ATTR) === asked.collectionSlug &&
      (element.getAttribute(DATA_VE_KIND_ATTR) ?? "collection") === asked.kind &&
      (asked.docId === undefined || element.getAttribute(DATA_VE_DOC_ID_ATTR) === asked.docId)
  );
  return { key: asked.key, marked, scope: message.scope === "field" ? "field" : "row" };
};

type Targets = { elements: Element[] };

/**
 * What to show, from the most exact: for a field, the first of the elements marked with its key that is drawn,
 * then what is marked inside it; then, for a field or a row, the shown elements of the row that holds it, and of
 * the row that holds that. A target hidden at the moment (in a closed accordion or tab) falls to the next.
 */
const targetsOf = (doc: Document, message: PlainObject): Targets | null => {
  const asked = markedOf(doc, message);
  if (!asked) return null;
  const { key, marked, scope } = asked;
  const keyOf = (element: Element) => element.getAttribute(DATA_VE_KEY_ATTR) ?? "";
  if (scope === "field") {
    const exact = marked.find((element) => keyOf(element) === key && isShown(element));
    if (exact) return { elements: [exact] };
  }
  for (const candidate of blockKeysToTry(key)) {
    const shown = marked.filter(
      (element) => keyIsInside(keyOf(element), candidate) && isShown(element)
    );
    if (shown.length > 0) return { elements: shown };
  }
  return null;
};

const stickyTopOf = (doc: Document): number => {
  let top = 0;
  for (const cover of doc.querySelectorAll(`[${DATA_VE_COVER_ATTR}]`)) {
    const rect = cover.getBoundingClientRect();
    if (rect.top <= 1 && rect.bottom > top) top = rect.bottom;
  }
  return top;
};

const markOf = (element: Element): TargetMark => {
  const mark = element.getAttribute(DATA_VE_MARK_ATTR);
  return mark !== null && MARKS.has(mark) ? (mark as TargetMark) : "inline";
};

// The frame a field gets under the pointer, drawn for a moment over its element, in the colour of its mark.
const showFrames = (
  doc: Document,
  elements: readonly Element[],
  isStill: boolean
): (() => void) => {
  const win = doc.defaultView;
  const layer = doc.createElement("div");
  layer.setAttribute(DATA_VE_LAYER_ATTR, "pulse");
  Object.assign(layer.style, {
    height: "0",
    left: "0",
    pointerEvents: "none",
    position: "fixed",
    top: "0",
    width: "0",
    zIndex: "2147483645",
  });
  for (const element of elements) {
    if (!(element instanceof HTMLElement)) continue;
    const frame = doc.createElement("div");
    Object.assign(frame.style, {
      border: activeBorderOf(markOf(element)),
      borderRadius: FRAME_RADIUS,
      boxSizing: "border-box",
      left: "0",
      pointerEvents: "none",
      position: "absolute",
      top: "0",
    });
    layer.append(frame);
    placeFrame(frame, element, FRAME_ACTIVE_WIDTH);
  }
  doc.body.append(layer);
  const remove = () => layer.remove();
  if (isStill || typeof layer.animate !== "function") {
    const timer = win?.setTimeout(remove, FRAME_SHOWN_MS);
    return () => {
      if (timer !== undefined) win?.clearTimeout(timer);
      remove();
    };
  }
  const fade = layer.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], {
    duration: FRAME_FADE_MS,
    easing: "ease-out",
  });
  fade.onfinish = remove;
  return () => {
    fade.cancel();
    remove();
  };
};

const afterScroll = (win: Window, run: () => void) => {
  let isDone = false;
  const once = () => {
    if (isDone) return;
    isDone = true;
    win.removeEventListener("scrollend", once);
    run();
  };
  win.addEventListener("scrollend", once);
  win.setTimeout(once, SCROLL_PAUSE_MS);
};

/**
 * Scrolls the page to what the editor works on in the admin form, and shows its frame for a moment. A field focused
 * in the form is its own element on the page; a row is the union of the elements marked with its id. It is shown
 * also when it is in view already, and scrolled to only when it is not. The scroll happens in every mode, as
 * navigation; the frames only where the marks show (not in Off), and without a fade for the editor who asks for
 * less motion. The page being edited inline is left alone.
 */
export function hearFocusedBlock(
  win: Window,
  adminOrigin: () => string,
  modeOf: () => VisualEditingMode
): () => void {
  const doc = win.document;
  let hideFrames: (() => void) | null = null;

  const show = (message: PlainObject) => {
    if (message.type !== VE_FOCUS_BLOCK_TYPE) return;
    if (doc.activeElement?.closest(EDITED)) return;
    const targets = targetsOf(doc, message);
    const box = targets && unionOf(targets.elements);
    if (!targets || !box) return;
    const reduced = isReducedMotion(win);
    const inset = stickyTopOf(doc);
    const isInView = box.top >= inset && box.bottom <= win.innerHeight;
    if (!isInView) {
      win.scrollTo({
        behavior: reduced ? "auto" : "smooth",
        top: win.scrollY + box.top - inset - MARGIN_PX,
      });
    }
    hideFrames?.();
    hideFrames = null;
    if (modeOf() === "off") return;
    const frame = () => {
      hideFrames = showFrames(doc, targets.elements, reduced);
    };
    if (isInView || reduced) frame();
    else afterScroll(win, frame);
  };

  const stopHearing = hearTheAdmin(win, adminOrigin, show);
  return () => {
    stopHearing();
    hideFrames?.();
  };
}
