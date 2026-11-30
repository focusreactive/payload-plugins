import type { Point, TargetGeometry } from "./targetGeometry.js";
import type { IsShown } from "./targetSelector.js";

import { holds } from "./targetGeometry.js";

type Measured = {
  geometry: TargetGeometry;
  areas: readonly (readonly [HTMLElement, readonly DOMRect[]])[];
};

export type HitAreaOf = (target: HTMLElement, geometry: TargetGeometry) => readonly DOMRect[];

export interface TargetsAtPoint {
  innermostAt(point: Point): HTMLElement | null;
  dispose(): void;
}

export function createTargetsAtPoint(
  targets: () => HTMLElement[],
  isShown: IsShown,
  hitAreaOf: HitAreaOf,
  measureNow: () => TargetGeometry
): TargetsAtPoint {
  let measured: Measured | null = null;
  let frameRequest = 0;

  const forget = () => {
    measured = null;
    frameRequest = 0;
  };

  const measure = (): Measured => {
    if (measured) return measured;
    const geometry = measureNow();
    const areas = targets().map((target) => [target, hitAreaOf(target, geometry)] as const);
    measured = { areas, geometry };
    frameRequest = requestAnimationFrame(forget);
    return measured;
  };

  return {
    innermostAt(point) {
      const { areas, geometry } = measure();
      const hits = areas.flatMap(([target, area]) =>
        area.some((rect) => holds(rect, point)) && isShown(target) ? [target] : []
      );
      return geometry.topmostAt(
        hits.filter((hit) => !hits.some((other) => other !== hit && hit.contains(other))),
        point
      );
    },
    dispose() {
      if (frameRequest !== 0) cancelAnimationFrame(frameRequest);
      forget();
    },
  };
}
