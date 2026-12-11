import { describe, it, expect, vi } from "vitest";
import type { PayloadRequest } from "payload";

import { withJsonBody } from "../withJsonBody.js";

const asking = (headers: Record<string, string>): PayloadRequest => {
  return { headers: new Headers(headers) } as unknown as PayloadRequest;
};

const JSON_HEADERS = { "content-type": "application/json" };

describe("what a route will take in a body", () => {
  it("lets a well-formed request through to the handler", async () => {
    const handler = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));

    const response = await withJsonBody(handler)(
      asking({ ...JSON_HEADERS, "content-length": "120" })
    );

    expect(handler).toHaveBeenCalled();
    expect(response.status).toBe(204);
  });

  it("refuses a body that declares more than the route will take", async () => {
    const handler = vi.fn();

    const response = await withJsonBody(handler)(
      asking({ ...JSON_HEADERS, "content-length": String(1024 * 1024) })
    );

    expect(response.status).toBe(413);
    expect(handler, "a refusal after the handler has run is not a limit").not.toHaveBeenCalled();
  });

  it("refuses anything that is not JSON", async () => {
    const handler = vi.fn();

    const response = await withJsonBody(handler)(asking({ "content-type": "text/plain" }));

    expect(response.status).toBe(415);
    expect(handler).not.toHaveBeenCalled();
  });

  it("refuses a request that names no type at all", async () => {
    const handler = vi.fn();

    const response = await withJsonBody(handler)(asking({}));

    expect(response.status).toBe(415);
    expect(handler).not.toHaveBeenCalled();
  });

  it("reads the type as the sender meant it, parameters and casing aside", async () => {
    const handler = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));

    const response = await withJsonBody(handler)(
      asking({ "content-type": "Application/JSON; charset=utf-8" })
    );

    expect(response.status).toBe(204);
  });

  it("lets a request that declares no length through, which is the limit's known gap", async () => {
    const handler = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));

    const response = await withJsonBody(handler)(asking(JSON_HEADERS));

    expect(handler).toHaveBeenCalled();
    expect(response.status).toBe(204);
  });
});
