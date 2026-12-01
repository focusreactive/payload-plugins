import { describe, expect, it } from "vitest";

import { distanceTo, isOnTheWayTo } from "../../src/client/rows/toolbarAim";

const TOOLBAR = new DOMRect(400, 50, 200, 28);

const FROM = { x: 100, y: 300 };

describe("the way of the pointer from a row to its toolbar", () => {
  it("holds every point between where the pointer left the row and the toolbar", () => {
    expect(isOnTheWayTo(TOOLBAR, FROM, { x: 300, y: 180 })).toBe(true);
    expect(isOnTheWayTo(TOOLBAR, FROM, { x: 450, y: 90 })).toBe(true);
    expect(isOnTheWayTo(TOOLBAR, FROM, { x: 500, y: 60 })).toBe(true);
  });

  it("holds no point beside that way, behind the row or past the toolbar", () => {
    expect(isOnTheWayTo(TOOLBAR, FROM, { x: 100, y: 100 })).toBe(false);
    expect(isOnTheWayTo(TOOLBAR, FROM, { x: 500, y: 300 })).toBe(false);
    expect(isOnTheWayTo(TOOLBAR, FROM, { x: 50, y: 350 })).toBe(false);
    expect(isOnTheWayTo(TOOLBAR, FROM, { x: 700, y: 20 })).toBe(false);
  });

  it("measures how far a point is from the toolbar, nothing inside it", () => {
    expect(distanceTo(TOOLBAR, { x: 500, y: 60 })).toBe(0);
    expect(distanceTo(TOOLBAR, { x: 400, y: 178 })).toBe(100);
    expect(distanceTo(TOOLBAR, { x: 397, y: 46 })).toBe(5);
  });
});
