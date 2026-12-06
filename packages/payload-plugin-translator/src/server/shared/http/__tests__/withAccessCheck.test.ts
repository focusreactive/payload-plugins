import { describe, it, expect, vi, afterEach } from "vitest";
import type { PayloadRequest } from "payload";
import { withAccessCheck } from "../withAccessCheck.js";
import { ServerResponse } from "../ServerResponse.js";
import type { TranslatorAccess } from "../../access/types.js";

describe("withAccessCheck", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const createMockRequest = (): PayloadRequest =>
    ({
      // Payload stamps the strategy on every authenticated user; a double without one is not a request.
      user: { id: "user-1", _strategy: "local-jwt" },
    }) as unknown as PayloadRequest;

  const createAnonymousRequest = (): PayloadRequest =>
    ({ user: null }) as unknown as PayloadRequest;

  const createMockAccessGuard = (allowed: boolean): TranslatorAccess => {
    const gate = vi.fn().mockResolvedValue(allowed);
    return { translate: gate, translateInBulk: gate, publish: gate, manageJobs: gate };
  };

  it("calls handler when access is allowed", async () => {
    const expectedResponse = ServerResponse.success({ data: "test" });
    const handler = vi.fn().mockResolvedValue(expectedResponse);
    const accessGuard = createMockAccessGuard(true);
    const req = createMockRequest();

    const wrappedHandler = withAccessCheck(handler, accessGuard, "enqueue");
    const result = await wrappedHandler(req);

    expect(accessGuard.translate).toHaveBeenCalledWith({ req, channel: "session" });
    expect(handler).toHaveBeenCalledWith(req);
    expect(result).toBe(expectedResponse);
  });

  it("returns 403 when access is denied", async () => {
    const handler = vi.fn().mockResolvedValue(ServerResponse.success());
    const accessGuard = createMockAccessGuard(false);
    const req = createMockRequest();

    const wrappedHandler = withAccessCheck(handler, accessGuard, "cancel");
    const result = await wrappedHandler(req);

    expect(accessGuard.translate).toHaveBeenCalledWith({ req, channel: "session" });
    expect(handler).not.toHaveBeenCalled();
    expect(result.status).toBe(403);
    expect(await result.json()).toEqual({ message: "Forbidden" });
  });

  it("returns 401 without asking a guard that would allow, when the request has no user", async () => {
    const handler = vi.fn().mockResolvedValue(ServerResponse.success());
    const accessGuard = createMockAccessGuard(true);

    const result = await withAccessCheck(handler, accessGuard, "enqueue")(createAnonymousRequest());

    expect(accessGuard.translate).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
    expect(result.status).toBe(401);
    expect(await result.json()).toEqual({ message: "Unauthorized" });
  });

  it("passes the request and the caller's channel to the gate", async () => {
    const handler = vi.fn().mockResolvedValue(ServerResponse.success());
    const accessGuard = createMockAccessGuard(true);
    const req = createMockRequest();

    const wrappedHandler = withAccessCheck(handler, accessGuard, "dismiss-staleness");
    await wrappedHandler(req);

    expect(accessGuard.translate).toHaveBeenCalledWith({ req, channel: "session" });
  });

  it("returns 403 for a truthy answer that is not true, and does not run the handler", async () => {
    const handler = vi.fn().mockResolvedValue(ServerResponse.success());
    const almostYes = {
      translate: vi.fn().mockResolvedValue("yes"),
      translateInBulk: vi.fn().mockResolvedValue("yes"),
      publish: vi.fn().mockResolvedValue("yes"),
      manageJobs: vi.fn().mockResolvedValue("yes"),
    } as unknown as TranslatorAccess;

    const result = await withAccessCheck(handler, almostYes, "enqueue")(createMockRequest());

    expect(handler).not.toHaveBeenCalled();
    expect(result.status).toBe(403);
  });

  it("returns 403 when the guard throws, instead of letting the failure out", async () => {
    const handler = vi.fn().mockResolvedValue(ServerResponse.success());
    const exploding = {
      check: vi.fn().mockRejectedValue(new Error("guard exploded")),
    } as unknown as TranslatorAccess;
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const result = await withAccessCheck(handler, exploding, "enqueue")(createMockRequest());

    expect(handler).not.toHaveBeenCalled();
    expect(result.status).toBe(403);
  });
});
