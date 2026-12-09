import type { Mock } from "vitest";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  directEndpointCaller,
  NO_REPLY,
  ROW_ENDPOINT_TIME_LIMIT_MS,
} from "../../src/shared/endpointCaller";
import { VE_FIELD_EDIT_PATH, VE_ROW_OPERATION_PATH } from "../../src/shared/protocol";

const neverAnswered = (_url: string, init: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  });

describe("a request the page sends to an endpoint itself", () => {
  let fetchOf: Mock;

  beforeEach(() => {
    vi.useFakeTimers();
    fetchOf = vi.fn(neverAnswered);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("gives up on rows unanswered past the time the admin route waits, as a request with no reply", async () => {
    const caller = directEndpointCaller(() => "/api", { fetch: fetchOf } as unknown as Window);

    const replied = caller.post(VE_ROW_OPERATION_PATH, {});
    await vi.advanceTimersByTimeAsync(ROW_ENDPOINT_TIME_LIMIT_MS);

    expect(await replied).toEqual(NO_REPLY);
  });

  it("sets no time limit on a text edit, whose save may take as long as Payload needs", () => {
    const caller = directEndpointCaller(() => "/api", { fetch: fetchOf } as unknown as Window);

    void caller.post(VE_FIELD_EDIT_PATH, {});

    expect(fetchOf.mock.calls[0]?.[1]).not.toHaveProperty("signal");
  });
});
