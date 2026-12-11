import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isolateObjectProperty, type PayloadRequest } from "payload";

import type { TranslatorGate } from "../../../../types/TranslatorAccess.types.js";
import { granting } from "./fixtures/saveRuntime.js";
import { logger, saveArgs, saveHook, saveRequest } from "./fixtures/saveHook.js";

const NEW = { id: "1", title: "NEW", _status: "published" };
const OLD = { id: "1", title: "OLD", _status: "published" };
const request = () => saveRequest({ history: [NEW, OLD] });

const ids = (count: number) => Array.from({ length: count }, (_, at) => String(at + 1));
const counting = (answer: boolean | Promise<boolean> | (() => never)) => {
  return vi.fn<TranslatorGate>(() => (typeof answer === "function" ? answer() : answer));
};

describe("a bulk save serves many documents from one request", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.useRealTimers());

  it("asks each right once for 50 documents saved in parallel", async () => {
    const translate = counting(true);
    const publish = counting(true);
    const { hook, enqueue } = saveHook({ gates: { translate, publish } });
    const req = request();

    await Promise.all(ids(50).map((id) => hook(saveArgs({ id, req }))));

    expect(translate).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledTimes(50);
  });

  it("logs a failing gate's cause once and each document's skip once", async () => {
    const translate = counting(() => {
      throw new Error("rate limited");
    });
    const { hook, enqueue } = saveHook({ gates: { translate, publish: granting } });
    const req = request();

    await Promise.all(ids(50).map((id) => hook(saveArgs({ id, req }))));

    expect(translate).toHaveBeenCalledTimes(1);
    expect(enqueue).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledTimes(50);
  });

  it("sequential: a hung gate costs one bound for the request, not one per document", async () => {
    vi.useFakeTimers();
    const translate = counting(new Promise<boolean>(() => undefined));
    const { hook } = saveHook({ gates: { translate, publish: granting } });
    const req = request();

    const sequence = (async () => {
      for (const id of ids(50)) await hook(saveArgs({ id, req }));
    })();
    await vi.advanceTimersByTimeAsync(5000);
    await sequence;

    expect(translate).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("verdict lifetime", () => {
  beforeEach(() => vi.clearAllMocks());

  it("a throwing gate shares one failed verdict for the whole request", async () => {
    const translate = counting(() => {
      throw new Error("down");
    });
    const { hook } = saveHook({ gates: { translate, publish: granting } });
    const req = request();

    for (const id of ids(3)) await hook(saveArgs({ id, req }));

    expect(translate).toHaveBeenCalledTimes(1);
  });

  it("two unrelated requests never share a verdict, with or without a transaction id", async () => {
    const translate = counting(true);
    const { hook } = saveHook({ gates: { translate, publish: granting } });

    await hook(saveArgs({ history: [NEW, OLD] }));
    await hook(saveArgs({ history: [NEW, OLD] }));
    await hook(saveArgs({ history: [NEW, OLD], transactionID: "tx-1" }));
    await hook(saveArgs({ history: [NEW, OLD], transactionID: "tx-1" }));

    expect(translate).toHaveBeenCalledTimes(4);
  });

  it("a right revoked between two requests of the same user is refused at the second", async () => {
    let allowed = true;
    const translate: TranslatorGate = () => allowed;
    const { hook, enqueue } = saveHook({ gates: { translate, publish: granting } });

    await hook(saveArgs());
    allowed = false;
    await hook(saveArgs());

    expect(enqueue).toHaveBeenCalledTimes(1);
  });
});

describe("an upload collection gives each document of a bulk its own proxy over the request", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.useRealTimers());

  const proxiesOver = (count: number) => {
    const req = request();
    return ids(count).map((id) => {
      const proxy = isolateObjectProperty(req as unknown as PayloadRequest, [
        "file",
        "payloadUploadSizes",
      ]);
      return saveArgs({ id, req: proxy });
    });
  };

  it("upload proxy: 20 documents ask each right once", async () => {
    const translate = counting(true);
    const publish = counting(true);
    const { hook, enqueue } = saveHook({ gates: { translate, publish } });

    await Promise.all(proxiesOver(20).map((args) => hook(args)));

    expect(translate).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledTimes(20);
  });

  it("upload proxy hung gate: a sequential bulk waits one bound per right, and commits with nothing queued", async () => {
    vi.useFakeTimers();
    const translate = counting(new Promise<boolean>(() => undefined));
    const { hook, enqueue } = saveHook({ gates: { translate, publish: granting } });

    const sequence = (async () => {
      for (const args of proxiesOver(20)) await hook(args);
    })();
    await vi.advanceTimersByTimeAsync(5000);
    await sequence;

    expect(translate).toHaveBeenCalledTimes(1);
    expect(enqueue).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
