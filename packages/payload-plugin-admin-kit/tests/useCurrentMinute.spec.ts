// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useCurrentMinute } from "../src/ui/useCurrentMinute";

const MINUTE_MS = 60_000;
const NOON = new Date("2026-05-01T12:00:00.000Z").getTime();

const CurrentMinute = () => createElement("output", null, String(useCurrentMinute()));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("useCurrentMinute", () => {
  it("gives the start of the minute and moves to the next one when it begins", () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOON + 20_000);
    const { result } = renderHook(() => useCurrentMinute());
    expect(result.current).toBe(NOON);

    act(() => {
      vi.advanceTimersByTime(MINUTE_MS);
    });

    expect(result.current).toBe(NOON + MINUTE_MS);
  });

  it("runs one interval for every subscriber and clears it when the last one unmounts", () => {
    vi.useFakeTimers();
    const first = renderHook(() => useCurrentMinute());
    const second = renderHook(() => useCurrentMinute());
    expect(vi.getTimerCount()).toBe(1);

    first.unmount();
    expect(vi.getTimerCount()).toBe(1);

    second.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("knows no time while rendering on the server", () => {
    expect(renderToStaticMarkup(createElement(CurrentMinute))).toBe("<output>null</output>");
  });
});
