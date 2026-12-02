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

const ROOM_INSIDE_IN_TOOLBARS = 2;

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
  const hasRoomInside = target.bottom - target.top > toolbar.height * ROOM_INSIDE_IN_TOOLBARS;
  const beginsAtTheRow = (place: { left: number; top: number }): boolean =>
    place.left >= target.left - frameWidth &&
    place.left < target.right &&
    (place.top === top || hasRoomInside || !overlaps(boxAt(place, toolbar), target));
  const belowTheRow = { left, top: target.bottom + frameWidth };
  const aside =
    besideWhatIsInTheWay.find(beginsAtTheRow) ??
    (isFree(belowTheRow) ? belowTheRow : besideWhatIsInTheWay.at(0));
  return aside
    ? { ...aside, isMovedAside: true, side }
    : { ...atTheCorner, isMovedAside: false, side };
};
