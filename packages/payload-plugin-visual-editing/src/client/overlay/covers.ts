import { rectInZoomOf, zoomOf } from "./zoom.js";

import type { Point } from "./targetGeometry.js";

const rectPath = (left: number, top: number, right: number, bottom: number, origin: Point) => {
  const x1 = left - origin.x;
  const y1 = top - origin.y;
  const x2 = right - origin.x;
  const y2 = bottom - origin.y;
  return `${x1}px ${y1}px, ${x2}px ${y1}px, ${x2}px ${y2}px, ${x1}px ${y2}px, ${x1}px ${y1}px`;
};

export const clipUnderCovers = (
  box: HTMLElement,
  boxOriginInViewport: Point,
  coversOutside: readonly DOMRect[]
): void => {
  const holes = coversOutside.map((rect) => {
    const { bottom, left, right, top } = rectInZoomOf(box, rect);
    return rectPath(left, top, right, bottom, boxOriginInViewport);
  });

  if (holes.length === 0) {
    box.style.clipPath = "";
    return;
  }

  const zoom = zoomOf(box);
  const viewport = rectPath(
    0,
    0,
    window.innerWidth / zoom,
    window.innerHeight / zoom,
    boxOriginInViewport
  );
  const backToStart = `${-boxOriginInViewport.x}px ${-boxOriginInViewport.y}px`;
  box.style.clipPath = `polygon(evenodd, ${[viewport, ...holes].join(`, ${backToStart}, `)})`;
};
