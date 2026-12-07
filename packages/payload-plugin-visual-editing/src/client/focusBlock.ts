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
import {
  activeBorderOf,
  DATA_VE_LAYER_ATTR,
  DATA_VE_MARK_ATTR,
  FRAME_ACTIVE_WIDTH,
  FRAME_RADIUS,
  type TargetMark,
} from "./overlay/constants.js";
import { placeFrame } from "./overlay/frameLayer.js";
import { measureTargets } from "./overlay/targetGeometry.js";
import { type Bars, isSeenNow, pinnedBarsOf, visiblePartOf } from "./pageVisibility.js";

const MARGIN_PX = 16;
const FRAME_SHOWN_MS = 1200;
const FRAME_FADE_MS = 1200;
const SCROLL_SETTLE_CAP_MS = 3000;
const SCROLL_STILL_FRAMES = 4;
const FRAME_INTERVAL_MS = 16;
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
  const placements: (() => void)[] = [];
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
    placements.push(() => {
      const geometry = measureTargets(null);
      placeFrame(frame, element, FRAME_ACTIVE_WIDTH, {
        ...geometry,
        coversBeneathFrame: (target) => [
          ...geometry.coversBeneathFrame(target),
          ...bars.top,
          ...bars.bottom,
        ],
      });
    });
  }
  const replace = () => {
    for (const place of placements) place();
  };
  replace();
  doc.body.append(layer);
  const following = new AbortController();
  win?.addEventListener("scroll", replace, { passive: true, signal: following.signal });
  win?.addEventListener("resize", replace, { signal: following.signal });
  const remove = () => {
    following.abort();
    layer.remove();
  };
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

const nextFrame = (win: Window, callback: () => void): (() => void) => {
  if (typeof win.requestAnimationFrame === "function") {
    const id = win.requestAnimationFrame(callback);
    return () => win.cancelAnimationFrame(id);
  }
  const id = win.setTimeout(callback, FRAME_INTERVAL_MS);
  return () => win.clearTimeout(id);
};

const afterScroll = (win: Window, measure: () => string, run: () => void): (() => void) => {
  const controller = new AbortController();
  const { signal } = controller;
  const finish = () => {
    if (signal.aborted) return;
    controller.abort();
    run();
  };
  let last = measure();
  let stillFrames = 0;
  let cancelFrame: (() => void) | undefined;
  const poll = () => {
    const now = measure();
    stillFrames = now === last ? stillFrames + 1 : 0;
    last = now;
    if (stillFrames >= SCROLL_STILL_FRAMES) finish();
    else cancelFrame = nextFrame(win, poll);
  };
  cancelFrame = nextFrame(win, poll);
  win.addEventListener("scrollend", finish, { signal });
  const cap = win.setTimeout(finish, SCROLL_SETTLE_CAP_MS);
  signal.addEventListener("abort", () => {
    win.clearTimeout(cap);
    cancelFrame?.();
  });
  return () => controller.abort();
};

export function hearFocusedBlock(
  win: Window,
  adminOrigin: () => string,
  modeOf: () => VisualEditingMode
): () => void {
  const doc = win.document;
  let hideFrames: (() => void) | null = null;
  let cancelAfterScroll: (() => void) | null = null;

  const show = (message: PlainObject) => {
    if (message.type !== VE_FOCUS_BLOCK_TYPE) return;
    if (doc.activeElement?.closest(EDITED)) return;
    cancelAfterScroll?.();
    cancelAfterScroll = null;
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
    const landingOf = () => {
      const landed = unionOf((stages[first] ?? []).filter((el) => visiblePartOf(win, el, false)));
      return `${win.scrollY}:${landed ? `${landed.top},${landed.left},${landed.bottom},${landed.right}` : "none"}`;
    };
    const frameFirstSeenStage = () => {
      const settled = pinnedBarsOf(win);
      for (const stage of stages.slice(first)) {
        const seen = stage.filter((el) => isSeenNow(win, el, settled));
        if (seen.length === 0) continue;
        hideFrames = showFrames(doc, seen, reduced, settled);
        return;
      }
    };
    if (isInView || reduced) frameFirstSeenStage();
    else cancelAfterScroll = afterScroll(win, landingOf, frameFirstSeenStage);
  };

  const stopHearing = hearTheAdmin(win, adminOrigin, show);
  return () => {
    stopHearing();
    cancelAfterScroll?.();
    hideFrames?.();
  };
}
