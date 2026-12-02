import { describe, it, expect, vi } from "vitest";
import type { PayloadRequest } from "payload";
import { withAccessCheck } from "../withAccessCheck.js";
import { ServerResponse } from "../ServerResponse.js";
import type { AccessGuard } from "../../access/types.js";

describe("withAccessCheck", () => {
  const createMockRequest = (): PayloadRequest =>
    ({
      user: { id: "user-1" },
    }) as unknown as PayloadRequest;

  const createAnonymousRequest = (): PayloadRequest =>
    ({ user: null }) as unknown as PayloadRequest;

  const createMockAccessGuard = (allowed: boolean): AccessGuard => ({
    check: vi.fn().mockResolvedValue(allowed),
  });

  it("calls handler for a signed-in caller when no access guard provided", async () => {
    const expectedResponse = ServerResponse.success();
    const handler = vi.fn().mockResolvedValue(expectedResponse);
    const req = createMockRequest();

    const result = await withAccessCheck(handler)(req);

    expect(handler).toHaveBeenCalledWith(req);
    expect(result).toBe(expectedResponse);
  });

  it("calls handler when access is allowed", async () => {
    const expectedResponse = ServerResponse.success({ data: "test" });
    const handler = vi.fn().mockResolvedValue(expectedResponse);
    const accessGuard = createMockAccessGuard(true);
    const req = createMockRequest();

    const wrappedHandler = withAccessCheck(handler, accessGuard);
    const result = await wrappedHandler(req);

    expect(accessGuard.check).toHaveBeenCalledWith({ req });
    expect(handler).toHaveBeenCalledWith(req);
    expect(result).toBe(expectedResponse);
  });

  it("returns 403 when access is denied", async () => {
    const handler = vi.fn().mockResolvedValue(ServerResponse.success());
    const accessGuard = createMockAccessGuard(false);
    const req = createMockRequest();

    const wrappedHandler = withAccessCheck(handler, accessGuard);
    const result = await wrappedHandler(req);

    expect(accessGuard.check).toHaveBeenCalledWith({ req });
    expect(handler).not.toHaveBeenCalled();
    expect(result.status).toBe(403);
    expect(await result.json()).toEqual({ message: "Forbidden" });
  });

  it("returns 401 without asking a guard that would allow, when the request has no user", async () => {
    const handler = vi.fn().mockResolvedValue(ServerResponse.success());
    const accessGuard = createMockAccessGuard(true);

    const result = await withAccessCheck(handler, accessGuard)(createAnonymousRequest());

    expect(accessGuard.check).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
    expect(result.status).toBe(401);
    expect(await result.json()).toEqual({ message: "Unauthorized" });
  });

  it("returns 401 when the request has no user and no access guard provided", async () => {
    const handler = vi.fn().mockResolvedValue(ServerResponse.success());

    const result = await withAccessCheck(handler)(createAnonymousRequest());

    expect(handler).not.toHaveBeenCalled();
    expect(result.status).toBe(401);
  });

  it("passes request to access guard", async () => {
    const handler = vi.fn().mockResolvedValue(ServerResponse.success());
    const accessGuard = createMockAccessGuard(true);
    const req = createMockRequest();

    const wrappedHandler = withAccessCheck(handler, accessGuard);
    await wrappedHandler(req);

    expect(accessGuard.check).toHaveBeenCalledWith({ req });
  });
});
