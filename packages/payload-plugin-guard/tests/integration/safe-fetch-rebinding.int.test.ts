import { lookup } from "node:dns/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { safeFetch } from "../../src";

vi.mock("node:dns/promises", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:dns/promises")>();
  return { ...original, lookup: vi.fn(original.lookup) };
});

const PUBLIC_ADDRESS = "192.88.99.1";

let server: Server;
let port: number;
let requests = 0;

beforeAll(async () => {
  server = createServer((_request, response) => {
    requests += 1;
    response.end("private");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  ({ port } = server.address() as AddressInfo);
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

describe("safeFetch pins the connection to the checked addresses", () => {
  it("never reaches the private address a host answers after the check", async () => {
    vi.mocked(lookup).mockResolvedValueOnce([{ address: PUBLIC_ADDRESS, family: 4 }] as never);

    const outcome = await safeFetch(`http://localhost:${port}/`, {
      allowedHosts: ["localhost"],
      timeoutMs: 300,
    })
      .then((response) => response.text())
      .catch((error: unknown) => (error as Error).name);

    expect(vi.mocked(lookup)).toHaveBeenCalledTimes(1);
    expect(outcome).not.toBe("private");
    expect(requests).toBe(0);
  });

  it("refuses to fetch under a runtime whose fetch cannot be pinned", async () => {
    vi.stubGlobal("process", { ...process, versions: { ...process.versions, bun: "1.3.0" } });
    try {
      const outcome = await safeFetch(`http://localhost:${port}/`, {
        allowedHosts: ["localhost"],
      }).catch((error: unknown) => (error as Error).message);
      expect(outcome).toMatch(/cannot pin the connection/u);
      expect(requests).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
