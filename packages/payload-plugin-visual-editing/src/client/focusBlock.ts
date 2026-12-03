import type { PlainObject } from "../shared/plainObject.js";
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
import { ACCENT_VAR, DATA_VE_LAYER_ATTR, DEFAULT_ACCENT } from "./overlay/constants.js";
import { DATA_VE_COVER_ATTR } from "./overlay/targetGeometry.js";

// A press on the page asks the admin to focus its field, and the focus that follows must not bring the page back.
const PAGE_GESTURE_QUIET_MS = 1500;
const MARGIN_PX = 16;
const PULSE_MS = 900;
const EDITED = "[contenteditable='true'], [contenteditable='']";

const isReducedMotion = (win: Window): boolean =>
  win.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

type Box = { top: number; bottom: number; left: number; right: number };

const isDrawn = ({ height, width }: DOMRect): boolean => width > 0 || height > 0;

const unionOf = (rects: readonly DOMRect[]): Box | null => {
  const drawn = rects.filter(isDrawn);
  if (drawn.length === 0) return null;
  return {
    bottom: Math.max(...drawn.map((rect) => rect.bottom)),
    left: Math.min(...drawn.map((rect) => rect.left)),
    right: Math.max(...drawn.map((rect) => rect.right)),
    top: Math.min(...drawn.map((rect) => rect.top)),
  };
};

const elementsOfBlock = (doc: Document, message: PlainObject): Element[] => {
  const asked = readEditedField(message);
  if (!asked) return [];
  const marked = [...doc.querySelectorAll(`[${DATA_VE_KEY_ATTR}]`)].filter(
    (element) =>
      element.getAttribute(DATA_VE_COLLECTION_ATTR) === asked.collectionSlug &&
      (element.getAttribute(DATA_VE_KIND_ATTR) ?? "collection") === asked.kind &&
      (asked.docId === undefined || element.getAttribute(DATA_VE_DOC_ID_ATTR) === asked.docId)
  );
  for (const key of blockKeysToTry(asked.key)) {
    const inside = marked.filter((element) =>
      keyIsInside(element.getAttribute(DATA_VE_KEY_ATTR) ?? "", key)
    );
    if (inside.length > 0) return inside;
  }
  return [];
};

const stickyTopOf = (doc: Document): number => {
  let top = 0;
  for (const cover of doc.querySelectorAll(`[${DATA_VE_COVER_ATTR}]`)) {
    const rect = cover.getBoundingClientRect();
    if (rect.top <= 1 && rect.bottom > top) top = rect.bottom;
  }
  return top;
};

// A smooth scroll has no end event everywhere: the pulse follows `scrollend`, or a pause where it is missing.
const SCROLL_PAUSE_MS = 700;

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

const pulse = (doc: Document, box: Box) => {
  const win = doc.defaultView;
  if (!win?.document.body) return;
  const frame = doc.createElement("div");
  frame.setAttribute(DATA_VE_LAYER_ATTR, "pulse");
  Object.assign(frame.style, {
    border: `2px solid var(${ACCENT_VAR}, ${DEFAULT_ACCENT})`,
    borderRadius: "4px",
    boxSizing: "border-box",
    height: `${box.bottom - box.top}px`,
    left: `${box.left}px`,
    pointerEvents: "none",
    position: "fixed",
    top: `${box.top}px`,
    width: `${box.right - box.left}px`,
    zIndex: "2147483645",
  });
  doc.body.append(frame);
  const remove = () => frame.remove();
  if (typeof frame.animate !== "function") {
    win.setTimeout(remove, PULSE_MS);
    return;
  }
  frame.animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], {
    duration: PULSE_MS,
    easing: "ease-out",
  }).onfinish = remove;
};

/**
 * Scrolls the page to the block the editor works on in the admin form, and pulses its frame. The block is the union
 * of the marked elements of its row, found by the row's id. It is left alone when it is in view already, and while
 * the page is being edited or was just pressed (the focus in the form may be the page's own doing). The scroll
 * happens in every mode, as navigation; the pulse only where the marks show.
 */
export function hearFocusedBlock(
  win: Window,
  adminOrigin: () => string,
  modeOf: () => VisualEditingMode
): () => void {
  const doc = win.document;
  let lastGestureAt = Number.NEGATIVE_INFINITY;
  const noteGesture = () => {
    lastGestureAt = Date.now();
  };
  doc.addEventListener("pointerdown", noteGesture, true);
  doc.addEventListener("keydown", noteGesture, true);

  const show = (message: PlainObject) => {
    if (message.type !== VE_FOCUS_BLOCK_TYPE) return;
    if (Date.now() - lastGestureAt < PAGE_GESTURE_QUIET_MS) return;
    if (doc.activeElement?.closest(EDITED)) return;
    const box = unionOf(
      elementsOfBlock(doc, message).map((element) => element.getBoundingClientRect())
    );
    if (!box) return;
    const reduced = isReducedMotion(win);
    const inset = stickyTopOf(doc);
    const isInView = box.top >= inset && box.bottom <= win.innerHeight;
    if (!isInView) {
      win.scrollTo({
        behavior: reduced ? "auto" : "smooth",
        top: win.scrollY + box.top - inset - MARGIN_PX,
      });
    }
    if (reduced || modeOf() === "off") return;
    const pulseBlock = () => {
      const settled = unionOf(
        elementsOfBlock(doc, message).map((element) => element.getBoundingClientRect())
      );
      if (settled) pulse(doc, settled);
    };
    if (isInView) pulseBlock();
    else afterScroll(win, pulseBlock);
  };

  const stopHearing = hearTheAdmin(win, adminOrigin, show);
  return () => {
    stopHearing();
    doc.removeEventListener("pointerdown", noteGesture, true);
    doc.removeEventListener("keydown", noteGesture, true);
  };
}
