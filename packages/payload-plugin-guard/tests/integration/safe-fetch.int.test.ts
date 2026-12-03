import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { GuardError, safeFetch } from "../../src";

const LOCAL = "127.0.0.1";
const privateHosts = { hosts: [LOCAL], reason: "the test server runs on this machine" };

let server: Server;
let origin: string;

beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.url === "/slow") {
      setTimeout(() => response.end("late"), 2000);
      return;
    }
    if (request.url === "/redirect") {
      response.writeHead(302, { location: "http://169.254.169.254/" }).end();
      return;
    }
    response.end("local");
  });
  await new Promise<void>((resolve) => server.listen(0, LOCAL, resolve));
  origin = `http://${LOCAL}:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

describe("safeFetch against a local server", () => {
  it("refuses a loopback host unless it is listed in privateHosts with a reason", async () => {
    const refused = await safeFetch(`${origin}/`, { allowedHosts: [LOCAL] }).catch(
      (error: unknown) => error
    );
    expect(refused).toBeInstanceOf(GuardError);
    const response = await safeFetch(`${origin}/`, { allowedHosts: [LOCAL], privateHosts });
    expect(await response.text()).toBe("local");
  });

  it("still does not follow a redirect from a private host", async () => {
    const response = await safeFetch(`${origin}/redirect`, { allowedHosts: [LOCAL], privateHosts });
    expect(response.status).toBe(302);
  });

  it("gives up after timeoutMs", async () => {
    const started = Date.now();
    const error = await safeFetch(`${origin}/slow`, {
      allowedHosts: [LOCAL],
      privateHosts,
      timeoutMs: 100,
    }).catch((caught: unknown) => caught);
    expect((error as Error).name).toBe("TimeoutError");
    expect(Date.now() - started).toBeLessThan(1500);
  });
});
