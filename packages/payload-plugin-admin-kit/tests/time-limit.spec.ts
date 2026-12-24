import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { withTimeLimit } from "../src/time-limit";

const unhandled = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  process.on("unhandledRejection", unhandled);
});

afterEach(() => {
  process.off("unhandledRejection", unhandled);
  vi.useRealTimers();
  unhandled.mockClear();
});

describe("withTimeLimit", () => {
  it("passes on an answer or a failure in time, and leaves no timer", async () => {
    await expect(withTimeLimit(Promise.resolve(7), 1000)).resolves.toBe(7);
    await expect(withTimeLimit(Promise.reject(new Error("down")), 1000)).rejects.toThrow("down");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("fails at the limit, and takes a later failure of the read without a word", async () => {
    let fail: (error: Error) => void = () => undefined;
    const read = new Promise<never>((_resolve, reject) => {
      fail = reject;
    });
    const limited = expect(withTimeLimit(read, 1000)).rejects.toThrow("no answer within 1 s");
    await vi.advanceTimersByTimeAsync(1000);
    await limited;

    fail(new Error("too late"));
    vi.useRealTimers();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(unhandled).not.toHaveBeenCalled();
  });
});
