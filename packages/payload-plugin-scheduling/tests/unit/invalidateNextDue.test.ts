import type { Payload } from "payload";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { INVALIDATION_SETTLE_MS } from "../../src/constants";
import { invalidateNextDue, nextDueTag } from "../../src/invalidateNextDue";

const next = vi.hoisted(() => ({
  revalidateTag: vi.fn(),
  after: vi.fn(),
  settle: vi.fn(),
}));

vi.mock("next/cache.js", () => ({ revalidateTag: next.revalidateTag }));
vi.mock("next/server.js", () => ({ after: next.after }));
vi.mock("node:timers/promises", () => ({ setTimeout: next.settle }));

const logger = { warn: vi.fn(), error: vi.fn() };

const payload = {
  config: {
    custom: {
      "scheduled-publish": { secret: "secret", queue: "publishing", cacheLifetimeSeconds: 3600 },
    },
  },
  logger,
} as unknown as Payload;

const afterTask = () => next.after.mock.calls[0]?.[0] as () => Promise<void>;

beforeEach(() => {
  vi.resetAllMocks();
  next.settle.mockResolvedValue(undefined);
});

describe("invalidating the next due time", () => {
  it("expires the tag once, after the settle delay, outside the response", async () => {
    invalidateNextDue(payload);
    expect(next.revalidateTag).not.toHaveBeenCalled();

    await afterTask()();
    expect(next.settle).toHaveBeenCalledWith(INVALIDATION_SETTLE_MS);
    expect(next.revalidateTag).toHaveBeenCalledTimes(1);
    expect(next.revalidateTag).toHaveBeenCalledWith(nextDueTag("publishing"), { expire: 0 });
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it.each([
    "`after` was called outside a request scope",
    "`after` was called but the host does not support waitUntil",
  ])("warns with the reason when it cannot defer clearing (%s)", (reason) => {
    next.after.mockImplementation(() => {
      throw new Error(reason);
    });
    expect(() => invalidateNextDue(payload)).not.toThrow();
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("Could not defer clearing"));
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining(reason));
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining("within 3600 seconds plus one cron step")
    );
  });

  it("logs a failure to clear the cache inside the deferred task as an error", async () => {
    next.revalidateTag.mockImplementation(() => {
      throw new Error("incremental cache unavailable");
    });
    invalidateNextDue(payload);
    await afterTask()();
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ err: expect.any(Error) }),
      expect.stringContaining("failed")
    );
  });
});
