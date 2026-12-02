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

type Place = { left: number; top: number };

export const OBSTACLE_GAP_PX = 4;

const SHORT_ROW_IN_TOOLBARS = 2;

const overlaps = (one: Box, other: Box): boolean =>
  one.left < other.right &&
  other.left < one.right &&
  one.top < other.bottom &&
  other.top < one.bottom;

const boxAt = ({ left, top }: Place, { height, width }: Size): Box => ({
  bottom: top + height,
  left,
  right: left + width,
  top,
});

export const isFreeFor = (
  box: Box,
  { obstacles, viewport }: Pick<ToolbarPlacing, "obstacles" | "viewport">
): boolean =>
  box.left >= 0 &&
  box.right <= viewport.width &&
  box.top >= 0 &&
  box.bottom <= viewport.height &&
  !obstacles.some((obstacle) => overlaps(box, obstacle));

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
  const isFree = (place: Place): boolean =>
    isFreeFor(boxAt(place, toolbar), { obstacles, viewport });
  if (isFree(atTheCorner)) return { ...atTheCorner, isMovedAside: false, side };

  const inTheWay = obstacles.filter((obstacle) => overlaps(boxAt(atTheCorner, toolbar), obstacle));
  const isAShortRow = target.bottom - target.top <= toolbar.height * SHORT_ROW_IN_TOOLBARS;
  const belowTheRow = { left, top: target.bottom + frameWidth };
  const candidates = [
    ...inTheWay.flatMap((obstacle) => [
      { left: obstacle.right + OBSTACLE_GAP_PX, top },
      { left: obstacle.left - OBSTACLE_GAP_PX - toolbar.width, top },
      { left, top: obstacle.top - OBSTACLE_GAP_PX - toolbar.height },
      { left, top: obstacle.bottom + OBSTACLE_GAP_PX },
    ]),
    ...(isAShortRow ? [belowTheRow] : []),
  ].filter(isFree);
  const firstLeft = target.left - frameWidth;
  const coversTheRow = (place: Place): number => (overlaps(boxAt(place, toolbar), target) ? 1 : 0);
  const outsideTheRow = (place: Place): number =>
    Math.max(0, firstLeft - place.left, place.left - target.right);
  const offTheTop = (place: Place): number => (place.top === top ? 0 : 1);
  const awayFromTheCorner = (place: Place): number =>
    Math.abs(place.left - left) + Math.abs(place.top - top);
  const atTheRow = (place: Place): number => {
    if (offTheTop(place) + outsideTheRow(place) + coversTheRow(place) === 0) return 0;
    return place === belowTheRow ? 1 : 2;
  };
  const nearest = [...candidates].sort(
    (one, other) =>
      atTheRow(one) - atTheRow(other) ||
      coversTheRow(one) - coversTheRow(other) ||
      outsideTheRow(one) - outsideTheRow(other) ||
      offTheTop(one) - offTheTop(other) ||
      awayFromTheCorner(one) - awayFromTheCorner(other)
  );
  const [aside] = nearest;
  return aside
    ? { ...aside, isMovedAside: true, side }
    : { ...atTheCorner, isMovedAside: false, side };
};
