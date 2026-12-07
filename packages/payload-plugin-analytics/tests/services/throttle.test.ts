import { afterEach, describe, expect, it, vi } from "vitest";
import {
  __clearThrottleForTests,
  THROTTLE_MAX_REQUESTS,
  THROTTLE_WINDOW_MS,
  throttle,
} from "../../src/services/throttle";

afterEach(() => {
  __clearThrottleForTests();
  vi.useRealTimers();
});

describe("throttle", () => {
  it("refuses a user past the limit, without affecting other users", () => {
    for (let i = 0; i < THROTTLE_MAX_REQUESTS; i += 1) throttle("users:1");
    expect(() => throttle("users:1")).toThrow(expect.objectContaining({ status: 429 }));
    expect(() => throttle("users:2")).not.toThrow();
  });

  it("lets the user in again in the next window", () => {
    vi.useFakeTimers();
    for (let i = 0; i < THROTTLE_MAX_REQUESTS; i += 1) throttle("users:1");
    expect(() => throttle("users:1")).toThrow();
    vi.advanceTimersByTime(THROTTLE_WINDOW_MS);
    expect(() => throttle("users:1")).not.toThrow();
  });
});
