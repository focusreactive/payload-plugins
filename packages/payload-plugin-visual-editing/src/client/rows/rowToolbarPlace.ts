import type { BadgeSide } from "../overlay/editBadge.js";

import { placeBadge } from "../overlay/editBadge.js";

export type Box = Pick<DOMRect, "top" | "right" | "bottom" | "left">;

export type Size = { width: number; height: number };

export type ToolbarPlace = { left: number; top: number; side: BadgeSide; isMovedAside: boolean };

export type ToolbarPlacing = {
  toolbar: Size;
  target: Box;
  frameWidth: number;
  covers: readonly Box[];
  viewport: Size;
  obstacles: readonly Box[];
};

export const OBSTACLE_GAP_PX = 4;

const overlaps = (one: Box, other: Box): boolean =>
  one.left < other.right &&
  other.left < one.right &&
  one.top < other.bottom &&
  other.top < one.bottom;

const boxAt = ({ left, top }: { left: number; top: number }, { height, width }: Size): Box => ({
  bottom: top + height,
  left,
  right: left + width,
  top,
});

export const placeRowToolbar = ({
  covers,
  frameWidth,
  obstacles,
  target,
  toolbar,
  viewport,
}: ToolbarPlacing): ToolbarPlace => {
  const { side, top } = placeBadge({ badge: toolbar, covers, frameWidth, target, viewport });
  const furthestLeft = Math.max(0, viewport.width - toolbar.width);
  const left = Math.min(Math.max(0, target.left - frameWidth), furthestLeft);
  const atTheCorner = { left, top };
  const isFree = (place: { left: number; top: number }): boolean =>
    place.left >= 0 &&
    place.left <= furthestLeft &&
    place.top >= 0 &&
    place.top + toolbar.height <= viewport.height &&
    !obstacles.some((obstacle) => overlaps(boxAt(place, toolbar), obstacle));
  if (isFree(atTheCorner)) return { ...atTheCorner, isMovedAside: false, side };

  const inTheWay = obstacles.filter((obstacle) => overlaps(boxAt(atTheCorner, toolbar), obstacle));
  const aside = inTheWay
    .flatMap((obstacle) => [
      { left: obstacle.right + OBSTACLE_GAP_PX, top },
      { left: obstacle.left - OBSTACLE_GAP_PX - toolbar.width, top },
      { left, top: obstacle.top - OBSTACLE_GAP_PX - toolbar.height },
      { left, top: obstacle.bottom + OBSTACLE_GAP_PX },
    ])
    .find(isFree);
  return aside
    ? { ...aside, isMovedAside: true, side }
    : { ...atTheCorner, isMovedAside: false, side };
};

export type EdgeOfTheFrame = "top" | "bottom" | "middle";

export type EdgePlacing = {
  size: Size;
  target: Box;
  edge: EdgeOfTheFrame;
  viewport: Size;
  obstacles: readonly Box[];
};

const within = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), Math.max(min, max));

const lineOf = (edge: EdgeOfTheFrame, target: Box, viewport: Size): number => {
  if (edge === "top") return target.top;
  if (edge === "bottom") return target.bottom;
  return (Math.max(target.top, 0) + Math.min(target.bottom, viewport.height)) / 2;
};

export const placeOnEdge = ({
  edge,
  obstacles,
  size,
  target,
  viewport,
}: EdgePlacing): { left: number; top: number } | null => {
  const line = lineOf(edge, target, viewport);
  const firstLeft = Math.max(target.left, 0);
  const lastLeft = Math.min(target.right, viewport.width) - size.width;
  if (line < 0 || line > viewport.height || lastLeft < firstLeft) return null;
  const top = within(line - size.height / 2, 0, viewport.height - size.height);
  const isFree = (left: number): boolean =>
    left >= firstLeft &&
    left <= lastLeft &&
    !obstacles.some((obstacle) => overlaps(boxAt({ left, top }, size), obstacle));
  const centred = (firstLeft + lastLeft) / 2;
  if (isFree(centred)) return { left: centred, top };
  const aside = obstacles
    .filter((obstacle) => overlaps(boxAt({ left: centred, top }, size), obstacle))
    .flatMap((obstacle) => [
      obstacle.right + OBSTACLE_GAP_PX,
      obstacle.left - OBSTACLE_GAP_PX - size.width,
    ])
    .find(isFree);
  return aside === undefined ? null : { left: aside, top };
};
