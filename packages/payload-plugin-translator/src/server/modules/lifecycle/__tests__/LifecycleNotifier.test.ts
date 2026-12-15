import { describe, it, expect, vi } from "vitest";
import { LifecycleNotifier } from "../LifecycleNotifier.js";
import type { TranslationTask } from "../types.js";

const task: TranslationTask = {
  kind: "collection",
  collection: "posts",
  id: "doc-1",
  sourceLng: "en",
  targetLng: "de",
  handle: "run-1",
};

const makeLogger = () => ({ error: vi.fn() });

describe("LifecycleNotifier", () => {
  it("invokes onQueued with the task", async () => {
    const onQueued = vi.fn();
    await new LifecycleNotifier({ onQueued }, makeLogger()).queued(task);
    expect(onQueued).toHaveBeenCalledWith(task);
  });

  it("invokes onCompleted with the task", async () => {
    const onCompleted = vi.fn();
    await new LifecycleNotifier({ onCompleted }, makeLogger()).completed(task);
    expect(onCompleted).toHaveBeenCalledWith(task);
  });

  it("invokes onFailed with the task and the error", async () => {
    const onFailed = vi.fn();
    const error = new Error("boom");
    await new LifecycleNotifier({ onFailed }, makeLogger()).failed(task, error);
    expect(onFailed).toHaveBeenCalledWith(task, error);
  });

  it("is a no-op (no throw, no log) when the callback is absent", async () => {
    const logger = makeLogger();
    await expect(new LifecycleNotifier({}, logger).queued(task)).resolves.toBeUndefined();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("swallows and logs a synchronous throw from a callback", async () => {
    const logger = makeLogger();
    const notifier = new LifecycleNotifier(
      {
        onQueued: () => {
          throw new Error("sync boom");
        },
      },
      logger
    );
    await expect(notifier.queued(task)).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it("swallows and logs an async rejection from a callback", async () => {
    const logger = makeLogger();
    const notifier = new LifecycleNotifier(
      { onCompleted: () => Promise.reject(new Error("async boom")) },
      logger
    );
    await expect(notifier.completed(task)).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it("swallows and logs a synchronous throw from an onFailed callback", async () => {
    const logger = makeLogger();
    const error = new Error("boom");
    const notifier = new LifecycleNotifier(
      {
        onFailed: () => {
          throw new Error("sync boom");
        },
      },
      logger
    );
    await expect(notifier.failed(task, error)).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it("swallows and logs an async rejection from an onFailed callback", async () => {
    const logger = makeLogger();
    const error = new Error("boom");
    const notifier = new LifecycleNotifier(
      { onFailed: () => Promise.reject(new Error("async boom")) },
      logger
    );
    await expect(notifier.failed(task, error)).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it("awaits an async callback before resolving", async () => {
    let done = false;
    const notifier = new LifecycleNotifier(
      {
        onQueued: async () => {
          await Promise.resolve();
          done = true;
        },
      },
      makeLogger()
    );
    await notifier.queued(task);
    expect(done).toBe(true);
  });
});

describe("LifecycleNotifier — a failure with no onFailed configured", () => {
  it("writes no log of its own: the run record's report already names the failure", async () => {
    const logger = makeLogger();

    await new LifecycleNotifier({}, logger).failed(task, new Error("provider unreachable"));

    expect(logger.error).not.toHaveBeenCalled();
  });

  it("does not log when a configured onFailed handled it", async () => {
    const logger = makeLogger();
    const onFailed = vi.fn();

    await new LifecycleNotifier({ onFailed }, logger).failed(task, new Error("boom"));

    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("still logs a callback that threw, with the error it threw", async () => {
    const logger = makeLogger();
    const thrown = new Error("callback boom");

    await new LifecycleNotifier(
      {
        onFailed: () => {
          throw thrown;
        },
      },
      logger
    ).failed(task, new Error("boom"));

    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ err: thrown }));
  });
});
