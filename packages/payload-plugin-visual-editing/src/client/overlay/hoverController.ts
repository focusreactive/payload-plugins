import type { TargetMark } from "./constants.js";
import type { ActionOf, EditBadge } from "./editBadge.js";
import type { TargetRegistry } from "./targetRegistry.js";
import { type IsShown, findTargetAncestor } from "./targetSelector.js";
import {
  type Measure,
  type Point,
  areaOf,
  hasArea,
  holds,
  isWithin,
  liveMeasure,
  measureTargets,
  pointOf,
} from "./targetGeometry.js";

export type PointedTarget = (target: HTMLElement, at: Point) => HTMLElement;

export type HoverControllerDeps = {
  badge: EditBadge;
  registry: TargetRegistry;
  actionOf: ActionOf;
  isShown: IsShown;
  pointedTarget: PointedTarget;
  measure?: Measure;
  markOf?: (target: HTMLElement) => TargetMark;
};

export interface HoverController {
  attach(target: HTMLElement): void;
  detach(target: HTMLElement): void;
  refresh(target: HTMLElement): void;
  point(target: HTMLElement | null, at: Point): void;
  pointAtLayer(element: Element): void;
  dispose(): void;
}

const CLEAR_GRACE_MS = 250;

const WAY_MARGIN_MIN_PX = 24;

const WAY_MARGIN_MAX_PX = 48;

const WAY_MARGIN_PER_DISTANCE = 0.06;

const cornersOf = ({ bottom, left, right, top }: DOMRect): Point[] => [
  { x: left, y: top },
  { x: right, y: top },
  { x: right, y: bottom },
  { x: left, y: bottom },
];

const turn = (from: Point, to: Point, at: Point): number =>
  (to.x - from.x) * (at.y - from.y) - (to.y - from.y) * (at.x - from.x);

const isInTriangle = (at: Point, a: Point, b: Point, c: Point): boolean => {
  const turns = [turn(a, b, at), turn(b, c, at), turn(c, a, at)];
  return turns.every((side) => side >= 0) || turns.every((side) => side <= 0);
};

const distanceBetween = (one: Point, other: Point): number =>
  Math.hypot(one.x - other.x, one.y - other.y);

const centerOf = ({ height, left, top, width }: DOMRect): Point => ({
  x: left + width / 2,
  y: top + height / 2,
});

const distanceToSegment = (at: Point, start: Point, end: Point): number => {
  const run = { x: end.x - start.x, y: end.y - start.y };
  const squaredLength = run.x ** 2 + run.y ** 2;
  const projected =
    squaredLength === 0 ? 0 : ((at.x - start.x) * run.x + (at.y - start.y) * run.y) / squaredLength;
  const along = Math.min(1, Math.max(0, projected));
  return distanceBetween(at, { x: start.x + along * run.x, y: start.y + along * run.y });
};

const isOnTheWay = (from: Point, rect: DOMRect, at: Point): boolean => {
  const center = centerOf(rect);
  const distance = distanceBetween(from, center);
  if (distanceBetween(at, center) >= distance) return false;
  const margin = Math.min(
    Math.max(WAY_MARGIN_MIN_PX, distance * WAY_MARGIN_PER_DISTANCE),
    WAY_MARGIN_MAX_PX
  );
  const corners = cornersOf(rect);
  return corners.some(
    (corner, index) =>
      isInTriangle(at, from, corner, corners[(index + 1) % corners.length] as Point) ||
      distanceToSegment(at, from, corner) <= margin
  );
};

const spanOf = (one: DOMRect, other: DOMRect): DOMRect => {
  const left = Math.min(one.left, other.left);
  const top = Math.min(one.top, other.top);
  return new DOMRect(
    left,
    top,
    Math.max(one.right, other.right) - left,
    Math.max(one.bottom, other.bottom) - top
  );
};

const isSamePoint = (one: Point, other: Point): boolean => one.x === other.x && one.y === other.y;

export function createHoverController({
  badge,
  registry,
  actionOf,
  isShown,
  pointedTarget,
  measure = liveMeasure,
  markOf = () => "inline",
}: HoverControllerDeps): HoverController {
  const badgeElements: HTMLElement[] = [badge.labelElement, badge.actionElement];
  const isOfBadge = (element: Element): boolean =>
    badgeElements.some((part) => part === element || part.contains(element));
  let activeTarget: HTMLElement | null = null;
  let pendingSwitch: ReturnType<typeof setTimeout> | null = null;
  let nextAfterGrace: HTMLElement | null = null;
  let lastPointOnTarget: Point | null = null;
  let observedArea: HTMLElement | null = null;
  const resizes =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(() => {
          if (activeTarget?.isConnected) badge.reposition(activeTarget);
        });
  const targetListeners = new Map<
    HTMLElement,
    { area: HTMLElement; enter: (event: MouseEvent) => void; leave: (event: MouseEvent) => void }
  >();

  const cancelPendingSwitch = (): void => {
    if (pendingSwitch === null) return;
    clearTimeout(pendingSwitch);
    pendingSwitch = null;
  };

  const setActive = (next: HTMLElement | null) => {
    cancelPendingSwitch();
    if (next === activeTarget) return;
    lastPointOnTarget = null;
    if (activeTarget) {
      badge.hide();
      if (observedArea) resizes?.unobserve(observedArea);
      observedArea = null;
    }
    if (next) {
      const config = registry.get(next);
      if (config) badge.show(next, { ...config, mark: markOf(next) }, actionOf(next));
      observedArea = areaOf(next, measure);
      resizes?.observe(observedArea);
    }
    activeTarget = next;
  };

  const switchAfterGrace = (next: HTMLElement | null): void => {
    nextAfterGrace = next;
    if (pendingSwitch !== null) return;
    pendingSwitch = setTimeout(() => {
      pendingSwitch = null;
      setActive(nextAfterGrace);
    }, CLEAR_GRACE_MS);
  };

  const scheduleClear = (): void => switchAfterGrace(null);

  const badgeRectsOnTheWay = (target: HTMLElement, at: Point): DOMRect[] => {
    const area = measureTargets(null, measure).boxOf(target);
    const isStillOverTheTarget = holds(area, at);
    return badgeElements
      .map((part) => measure.boxOf(part))
      .filter(
        (rect) =>
          rect.width > 0 && rect.height > 0 && (isStillOverTheTarget || !isWithin(rect, area))
      );
  };

  const isBetweenTheTargetAndItsBadge = (target: HTMLElement, at: Point | null): boolean => {
    if (!at) return false;
    const area = measureTargets(null, measure).boxOf(target);
    return badgeElements
      .map((part) => measure.boxOf(part))
      .some((rect) => hasArea(rect) && holds(spanOf(area, rect), at));
  };

  const isOnTheWayToBadge = (target: HTMLElement, at: Point | null): boolean => {
    const from = lastPointOnTarget;
    if (!from || !at || isSamePoint(from, at)) return false;
    return badgeRectsOnTheWay(target, at).some((rect) => isOnTheWay(from, rect, at));
  };

  const request = (next: HTMLElement | null, at: Point | null): void => {
    if (next === activeTarget) {
      setActive(next);
      return;
    }
    if (!next && activeTarget && isBetweenTheTargetAndItsBadge(activeTarget, at)) {
      cancelPendingSwitch();
      return;
    }
    if (activeTarget && isOnTheWayToBadge(activeTarget, at)) {
      cancelPendingSwitch();
      switchAfterGrace(next);
      return;
    }
    if (next) setActive(next);
    else if (activeTarget) scheduleClear();
  };

  const onBadgeLeave = (event: MouseEvent) => {
    if (!activeTarget) return;
    const related = event.relatedTarget as Element | null;
    if (related && areaOf(activeTarget, measure).contains(related)) return;
    if (related && isOfBadge(related)) return;
    const nextTarget = related ? findTargetAncestor(related, isShown) : null;
    if (nextTarget) setActive(pointedTarget(nextTarget, pointOf(event)));
    else scheduleClear();
  };
  const onBadgeEnter = () => cancelPendingSwitch();
  for (const part of badgeElements) {
    part.addEventListener("mouseleave", onBadgeLeave);
    part.addEventListener("mouseenter", onBadgeEnter);
  }

  const repositionIfActive = () => {
    if (!activeTarget) return;
    if (!activeTarget.isConnected) {
      setActive(null);
      return;
    }
    badge.reposition(activeTarget);
  };
  window.addEventListener("scroll", repositionIfActive, { capture: true, passive: true });
  window.addEventListener("resize", repositionIfActive, { passive: true });
  window.addEventListener("input", repositionIfActive, { capture: true, passive: true });

  return {
    attach(target) {
      if (targetListeners.has(target)) return;
      const enter = (event: MouseEvent) => {
        const at = pointOf(event);
        if (isShown(target)) request(pointedTarget(target, at), at);
      };
      const leave = (event: MouseEvent) => {
        if (activeTarget !== target) return;
        const related = event.relatedTarget as Element | null;
        if (related && isOfBadge(related)) return;
        const at = pointOf(event);
        const next = related ? findTargetAncestor(related, isShown) : null;
        request(next && pointedTarget(next, at), at);
      };
      const area = areaOf(target, measure);
      area.addEventListener("mouseenter", enter);
      area.addEventListener("mouseleave", leave);
      targetListeners.set(target, { area, enter, leave });
    },
    detach(target) {
      const listeners = targetListeners.get(target);
      if (!listeners) return;
      listeners.area.removeEventListener("mouseenter", listeners.enter);
      listeners.area.removeEventListener("mouseleave", listeners.leave);
      targetListeners.delete(target);
      if (activeTarget === target) {
        cancelPendingSwitch();
        badge.hide();
        if (observedArea) resizes?.unobserve(observedArea);
        observedArea = null;
        activeTarget = null;
      }
    },
    point(target, at) {
      request(target, at);
      if (target && target === activeTarget) lastPointOnTarget = at;
    },
    pointAtLayer(element) {
      if (isOfBadge(element)) cancelPendingSwitch();
    },
    refresh(target) {
      if (activeTarget !== target) return;
      const config = registry.get(target);
      if (config) badge.show(target, { ...config, mark: markOf(target) }, actionOf(target));
    },
    dispose() {
      cancelPendingSwitch();
      resizes?.disconnect();
      window.removeEventListener("scroll", repositionIfActive, true);
      window.removeEventListener("resize", repositionIfActive);
      window.removeEventListener("input", repositionIfActive, true);
      for (const part of badgeElements) {
        part.removeEventListener("mouseleave", onBadgeLeave);
        part.removeEventListener("mouseenter", onBadgeEnter);
      }
      for (const listeners of targetListeners.values()) {
        listeners.area.removeEventListener("mouseenter", listeners.enter);
        listeners.area.removeEventListener("mouseleave", listeners.leave);
      }
      targetListeners.clear();
      if (activeTarget) {
        badge.hide();
        activeTarget = null;
      }
    },
  };
}
