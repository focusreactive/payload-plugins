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
import { measureTargets } from "./overlay/targetGeometry.js";
import type { Bars } from "./pageVisibility.js";
import { isSeenNow, pinnedBarsOf, visiblePartOf } from "./pageVisibility.js";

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

/**
 * What to show, most exact first: for a field each element marked with its key, one by one, then what is marked
 * inside it; then, for a field or a row, the elements of the row that holds it, and of the row that holds that.
 */
const stagesOf = (doc: Document, message: PlainObject): Element[][] => {
  const asked = markedOf(doc, message);
  if (!asked) return [];
  const { key, marked, scope } = asked;
  const keyOf = (element: Element) => element.getAttribute(DATA_VE_KEY_ATTR) ?? "";
  const exact =
    scope === "field" ? marked.filter((element) => keyOf(element) === key).map((one) => [one]) : [];
  const rows = blockKeysToTry(key).map((candidate) =>
    marked.filter((element) => keyIsInside(keyOf(element), candidate))
  );
  return [...exact, ...rows].filter((stage) => stage.length > 0);
};

const markOf = (element: Element): TargetMark => {
  const mark = element.getAttribute(DATA_VE_MARK_ATTR);
  return mark !== null && MARKS.has(mark) ? (mark as TargetMark) : "inline";
};

// The frame a field gets under the pointer, drawn for a moment over its element, in the colour of its mark.
const showFrames = (
  doc: Document,
  elements: readonly Element[],
  isStill: boolean,
  bars: Bars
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
    const geometry = measureTargets(null);
    placeFrame(frame, element, FRAME_ACTIVE_WIDTH, {
      ...geometry,
      coversBeneathFrame: (target) => [
        ...geometry.coversBeneathFrame(target),
        ...bars.top,
        ...bars.bottom,
      ],
    });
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
    const stages = stagesOf(doc, message);
    const first = stages.findIndex((stage) => stage.some((el) => visiblePartOf(win, el, false)));
    const chosen =
      first === -1 ? [] : (stages[first] ?? []).filter((el) => visiblePartOf(win, el, false));
    const box = unionOf(chosen);
    if (!box) return;
    const reduced = isReducedMotion(win);
    const bars = pinnedBarsOf(win);
    const isInView = box.top >= bars.topInset && box.bottom <= win.innerHeight - bars.bottomInset;
    if (!isInView) {
      win.scrollTo({
        behavior: reduced ? "auto" : "smooth",
        top: win.scrollY + box.top - bars.topInset - MARGIN_PX,
      });
    }
    hideFrames?.();
    hideFrames = null;
    if (modeOf() === "off") return;
    // Framed once the page has settled: the first stage whose elements a visitor sees, so a target hidden, clipped
    // away or under a bar falls to its row, and nothing seen means no frame.
    const frame = () => {
      const settled = pinnedBarsOf(win);
      for (const stage of stages.slice(first)) {
        const seen = stage.filter((el) => isSeenNow(win, el, settled));
        if (seen.length === 0) continue;
        hideFrames = showFrames(doc, seen, reduced, settled);
        return;
      }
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
