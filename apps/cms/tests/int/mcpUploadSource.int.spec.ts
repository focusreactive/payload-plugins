// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import { resolveSource } from "@/lib/plugins/mcp/tools/uploadImage/resolveSource";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the image source of the MCP upload tool", () => {
  it("downloads nothing while no host is allowed", async () => {
    vi.stubEnv("MCP_UPLOAD_ALLOWED_HOSTS", "");
    await expect(resolveSource("https://images.example.com/cat.png")).rejects.toThrow(
      /MCP_UPLOAD_ALLOWED_HOSTS/u
    );
  });

  it("refuses local paths, hosts that are not allowed and private addresses", async () => {
    vi.stubEnv("MCP_UPLOAD_ALLOWED_HOSTS", "images.example.com,127.0.0.1");
    await expect(resolveSource("/etc/passwd")).rejects.toThrow();
    await expect(resolveSource("file:///etc/passwd")).rejects.toThrow(/not allowed/u);
    await expect(resolveSource("https://other.example.com/cat.png")).rejects.toThrow(
      /not allowed/u
    );
    await expect(resolveSource("http://127.0.0.1:3333/api/users")).rejects.toThrow(/not allowed/u);
  });
});
