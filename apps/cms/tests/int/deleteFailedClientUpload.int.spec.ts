// @vitest-environment node
import type { PayloadRequest } from "payload";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  deleteFailedClientUpload,
  rememberClientUploadKey,
} from "@/lib/hooks/deleteFailedClientUpload";

const { del } = vi.hoisted(() => ({ del: vi.fn(async () => undefined) }));

vi.mock("@vercel/blob", () => ({ del }));

const stored = { _objectKey: "uuid-1", filename: "cat.png", prefix: "dev" };

const requestOf = () =>
  ({ context: {}, payload: { logger: { error: vi.fn() } } }) as unknown as PayloadRequest;

const remember = (req: PayloadRequest, args: Record<string, unknown>) =>
  (rememberClientUploadKey as (args: unknown) => unknown)({ req, ...args });

const failRequest = (req: PayloadRequest) =>
  (deleteFailedClientUpload as (args: unknown) => Promise<void>)({ req });

describe("cleanup of a client upload whose request failed", () => {
  beforeEach(() => {
    del.mockClear();
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "dummy-token");
  });

  it("deletes the new object when creating a document fails", async () => {
    const req = requestOf();
    remember(req, { data: stored, operation: "create" });
    await failRequest(req);
    expect(del).toHaveBeenCalledWith("dev/uuid-1/cat.png", { token: "dummy-token" });
  });

  it("deletes the new object when replacing the file of a document fails", async () => {
    const req = requestOf();
    remember(req, {
      data: { ...stored, _objectKey: "uuid-2" },
      operation: "update",
      originalDoc: stored,
    });
    await failRequest(req);
    expect(del).toHaveBeenCalledWith("dev/uuid-2/cat.png", { token: "dummy-token" });
  });

  it("keeps the stored file when an update that uploads nothing fails", async () => {
    const req = requestOf();
    remember(req, { data: { ...stored, alt: "x" }, operation: "update", originalDoc: stored });
    await failRequest(req);
    expect(del).not.toHaveBeenCalled();
  });

  it("deletes nothing for a request without a client upload", async () => {
    const req = requestOf();
    remember(req, { data: { alt: "x" }, operation: "create" });
    await failRequest(req);
    expect(del).not.toHaveBeenCalled();
  });
});
