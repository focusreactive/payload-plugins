import type { TargetMark } from "./constants.js";
import type { Measure, TargetGeometry } from "./targetGeometry.js";
import type { ShownInAFrame } from "./targetSelector.js";

import {
  DATA_VE_FRAME_ATTR,
  DATA_VE_LAYER_ATTR,
  FRAME_IDLE_WIDTH,
  FRAME_RADIUS,
  idleBorderOf,
} from "./constants.js";
import { clipUnderCovers } from "./covers.js";
import { areaOf, hasArea, isPinned, liveMeasure, measureTargets } from "./targetGeometry.js";
import { rectInZoomOf } from "./zoom.js";

export const placeFrame = (
  box: HTMLElement,
  target: HTMLElement,
  borderWidth: number,
  geometry: TargetGeometry = measureTargets(null)
): void => {
  const rect = geometry.boxOf(target);
  const hidden = rect.width === 0 && rect.height === 0;
  box.style.display = hidden ? "none" : "block";
  if (hidden) return;
  const { height, left, top, width } = rectInZoomOf(box, rect);
  const origin = { x: left - borderWidth, y: top - borderWidth };
  box.style.transform = `translate(${origin.x}px, ${origin.y}px)`;
  box.style.width = `${width + borderWidth * 2}px`;
  box.style.height = `${height + borderWidth * 2}px`;
  clipUnderCovers(box, origin, geometry.coversBeneathFrame(target));
};

export interface FrameLayer {
  add(target: HTMLElement): void;
  remove(target: HTMLElement): void;
  refresh(): void;
  dispose(): void;
}

export function createFrameLayer(
  root: Element,
  isShown: ShownInAFrame,
  measure: Measure = liveMeasure,
  markOf: (target: HTMLElement) => TargetMark = () => "inline"
): FrameLayer {
  const layer = document.createElement("div");
  layer.setAttribute(DATA_VE_LAYER_ATTR, "frames");
  Object.assign(layer.style, {
    position: "fixed",
    top: "0",
    left: "0",
    width: "0",
    height: "0",
    pointerEvents: "none",
    zIndex: "2147483646",
  } as Partial<CSSStyleDeclaration>);
  document.body.append(layer);

  const frames = new Map<HTMLElement, HTMLElement>();
  let frameRequest = 0;

  const place = (frame: HTMLElement, target: HTMLElement, geometry: TargetGeometry) => {
    frame.style.border = idleBorderOf(markOf(target));
    const box = geometry.boxOf(target);
    if (isShown(target) && hasArea(geometry.visibleAreaOf(box, target))) {
      placeFrame(frame, target, FRAME_IDLE_WIDTH, geometry);
    } else frame.style.display = "none";
  };

  const repositionAll = () => {
    frameRequest = 0;
    isShown.forget();
    const geometry = measureTargets(root, measure);
    for (const [target, frame] of frames) {
      place(frame, target, geometry);
    }
  };

  const schedule = () => {
    if (frameRequest !== 0) return;
    frameRequest = requestAnimationFrame(repositionAll);
  };

  const resizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
  resizes?.observe(document.documentElement);
  window.addEventListener("scroll", schedule, { capture: true, passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  window.addEventListener("transitionend", schedule, { capture: true, passive: true });
  window.addEventListener("animationend", schedule, { capture: true, passive: true });
  const movesAFrame = (restyled: Node): boolean =>
    [...frames.keys()].some((target) => restyled.contains(target) || target.contains(restyled)) ||
    (restyled instanceof Element && isPinned(restyled, measure));
  const restyles = new MutationObserver((records) => {
    if ([...new Set(records.map(({ target }) => target))].some(movesAFrame)) schedule();
  });
  restyles.observe(root, { attributeFilter: ["class", "style"], subtree: true });

  return {
    add(target) {
      if (frames.has(target)) return;
      const frame = document.createElement("div");
      frame.setAttribute(DATA_VE_FRAME_ATTR, "");
      Object.assign(frame.style, {
        position: "absolute",
        top: "0",
        left: "0",
        boxSizing: "border-box",
        borderRadius: FRAME_RADIUS,
        pointerEvents: "none",
      } as Partial<CSSStyleDeclaration>);
      layer.append(frame);
      place(frame, target, measureTargets(root, measure));
      frames.set(target, frame);
      resizes?.observe(areaOf(target, measure));
    },
    refresh: schedule,
    remove(target) {
      const frame = frames.get(target);
      if (!frame) return;
      frame.remove();
      frames.delete(target);
      resizes?.unobserve(areaOf(target, measure));
    },
    dispose() {
      if (frameRequest !== 0) cancelAnimationFrame(frameRequest);
      resizes?.disconnect();
      restyles.disconnect();
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("transitionend", schedule, true);
      window.removeEventListener("animationend", schedule, true);
      frames.clear();
      layer.remove();
    },
  };
}
