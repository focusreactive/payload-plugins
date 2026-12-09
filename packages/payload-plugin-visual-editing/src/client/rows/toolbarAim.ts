import type { Point } from "../overlay/targetGeometry.js";

const cornersOf = ({ bottom, left, right, top }: DOMRect): Point[] => [
  { x: left, y: top },
  { x: right, y: top },
  { x: right, y: bottom },
  { x: left, y: bottom },
];

const sideOf = (at: Point, from: Point, to: Point): number =>
  (at.x - to.x) * (from.y - to.y) - (from.x - to.x) * (at.y - to.y);

const isInTheTriangle = (at: Point, [one, two, three]: readonly [Point, Point, Point]): boolean => {
  const sides = [sideOf(at, one, two), sideOf(at, two, three), sideOf(at, three, one)];
  return !(sides.some((side) => side < 0) && sides.some((side) => side > 0));
};

const isInTheRect = ({ x, y }: Point, { bottom, left, right, top }: DOMRect): boolean =>
  x >= left && x <= right && y >= top && y <= bottom;

export const isOnTheWayTo = (toolbar: DOMRect, from: Point, at: Point): boolean => {
  if (isInTheRect(at, toolbar)) return true;
  const corners = cornersOf(toolbar);
  return corners.some((corner, position) =>
    corners.slice(position + 1).some((other) => isInTheTriangle(at, [from, corner, other]))
  );
};

export const distanceTo = ({ bottom, left, right, top }: DOMRect, { x, y }: Point): number =>
  Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
