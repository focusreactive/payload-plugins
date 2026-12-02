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

const SHORT_ROW_IN_TOOLBARS = 2;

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
  const besideWhatIsInTheWay = inTheWay
    .flatMap((obstacle) => [
      { left: obstacle.right + OBSTACLE_GAP_PX, top },
      { left: obstacle.left - OBSTACLE_GAP_PX - toolbar.width, top },
      { left, top: obstacle.top - OBSTACLE_GAP_PX - toolbar.height },
      { left, top: obstacle.bottom + OBSTACLE_GAP_PX },
    ])
    .filter(isFree);
  const isAShortRow = target.bottom - target.top <= toolbar.height * SHORT_ROW_IN_TOOLBARS;
  const beginsAtTheRow = (place: { left: number; top: number }): boolean =>
    place.top === top && place.left >= target.left - frameWidth && place.left < target.right;
  const belowTheRow = { left, top: target.bottom + frameWidth };
  const atAShortRow =
    besideWhatIsInTheWay.find(beginsAtTheRow) ?? (isFree(belowTheRow) ? belowTheRow : undefined);
  const aside = (isAShortRow ? atAShortRow : undefined) ?? besideWhatIsInTheWay.at(0);
  return aside
    ? { ...aside, isMovedAside: true, side }
    : { ...atTheCorner, isMovedAside: false, side };
};

export type EdgeOfTheFrame = "top" | "bottom" | "left" | "right" | "middle";

export type EdgePlacing = {
  size: Size;
  target: Box;
  edge: EdgeOfTheFrame;
  viewport: Size;
  obstacles: readonly Box[];
};

type Place = { left: number; top: number };

type Line = { first: number; last: number; isFree(at: number): boolean };

const within = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), Math.max(min, max));

const freePlaceOn = (
  { first, isFree, last }: Line,
  besides: (obstacle: Box) => number[],
  inTheWay: readonly Box[]
): number | null => {
  const isOnTheLine = (at: number): boolean => at >= first && at <= last && isFree(at);
  const middle = (first + last) / 2;
  if (last < first) return null;
  if (isOnTheLine(middle)) return middle;
  return inTheWay.flatMap(besides).find(isOnTheLine) ?? null;
};

export const NARROW_ROW_IN_BUTTONS = 6;

const placeOnASide = ({ edge, obstacles, size, target, viewport }: EdgePlacing): Place | null => {
  const line = edge === "left" ? target.left : target.right;
  if (line < 0 || line > viewport.width) return null;
  const isNarrow = target.right - target.left < size.width * NARROW_ROW_IN_BUTTONS;
  const outside = edge === "left" ? line - size.width : line;
  const left = within(isNarrow ? outside : line - size.width / 2, 0, viewport.width - size.width);
  const liesOver = (top: number) => (obstacle: Box) =>
    overlaps(boxAt({ left, top }, size), obstacle);
  const first = Math.max(target.top, 0);
  const last = Math.min(target.bottom, viewport.height) - size.height;
  const top = freePlaceOn(
    { first, isFree: (at) => !obstacles.some(liesOver(at)), last },
    (obstacle) => [obstacle.bottom + OBSTACLE_GAP_PX, obstacle.top - OBSTACLE_GAP_PX - size.height],
    obstacles.filter(liesOver((first + last) / 2))
  );
  return top === null ? null : { left, top };
};

const lineOf = (edge: EdgeOfTheFrame, target: Box, viewport: Size): number => {
  if (edge === "top") return target.top;
  if (edge === "bottom") return target.bottom;
  return (Math.max(target.top, 0) + Math.min(target.bottom, viewport.height)) / 2;
};

export const placeOnEdge = (placing: EdgePlacing): Place | null => {
  const { edge, obstacles, size, target, viewport } = placing;
  if (edge === "left" || edge === "right") return placeOnASide(placing);
  const line = lineOf(edge, target, viewport);
  if (line < 0 || line > viewport.height) return null;
  const top = within(line - size.height / 2, 0, viewport.height - size.height);
  const liesOver = (left: number) => (obstacle: Box) =>
    overlaps(boxAt({ left, top }, size), obstacle);
  const first = Math.max(target.left, 0);
  const last = Math.min(target.right, viewport.width) - size.width;
  const left = freePlaceOn(
    { first, isFree: (at) => !obstacles.some(liesOver(at)), last },
    (obstacle) => [obstacle.right + OBSTACLE_GAP_PX, obstacle.left - OBSTACLE_GAP_PX - size.width],
    obstacles.filter(liesOver((first + last) / 2))
  );
  return left === null ? null : { left, top };
};
