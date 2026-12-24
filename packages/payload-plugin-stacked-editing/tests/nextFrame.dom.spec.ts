// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FRAME_WAIT_LIMIT_MS, onNextFrame } from "../src/lib/nextFrame";

describe("what a panel waits a frame for", () => {
  let frames: FrameRequestCallback[];
  let cancelled: number[];

  const drawAFrame = () => {
    for (const [handle, callback] of frames.entries()) {
      if (!cancelled.includes(handle + 1)) callback(0);
    }
    frames = [];
  };

  beforeEach(() => {
    vi.useFakeTimers();
    frames = [];
    cancelled = [];
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
      frames.push(callback)
    );
    vi.stubGlobal("cancelAnimationFrame", (handle: number) => cancelled.push(handle));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("runs on the next frame the browser draws", () => {
    const run = vi.fn();
    onNextFrame(run);
    expect(run).not.toHaveBeenCalled();

    drawAFrame();

    expect(run).toHaveBeenCalledTimes(1);
  });

  it("runs all the same in a tab the browser draws no frames for, hidden or covered by another window", () => {
    const run = vi.fn();
    onNextFrame(run);

    vi.advanceTimersByTime(FRAME_WAIT_LIMIT_MS - 1);
    expect(run).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("runs once, whether the frame or the wait comes first", () => {
    const run = vi.fn();
    onNextFrame(run);

    drawAFrame();
    vi.advanceTimersByTime(FRAME_WAIT_LIMIT_MS * 2);

    expect(run).toHaveBeenCalledTimes(1);
    expect(cancelled).toEqual([1]);
  });

  it("does not run once it was cancelled, as when the panel closed before it opened", () => {
    const run = vi.fn();
    const cancel = onNextFrame(run);

    cancel();
    drawAFrame();
    vi.advanceTimersByTime(FRAME_WAIT_LIMIT_MS * 2);

    expect(run).not.toHaveBeenCalled();
  });
});
