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
    if (request.url === "/big") {
      response.end("x".repeat(1000));
      return;
    }
    if (request.url === "/chunked") {
      response.write("x".repeat(600));
      setTimeout(() => response.end("x".repeat(600)), 20);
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

  it("refuses a response larger than maxBytes, announced or streamed", async () => {
    const options = { allowedHosts: [LOCAL], privateHosts, maxBytes: 500 };
    const announced = await safeFetch(`${origin}/big`, options).catch((error: unknown) => error);
    expect(announced).toBeInstanceOf(GuardError);
    const streaming = await safeFetch(`${origin}/chunked`, options);
    const streamed = await streaming.text().catch((error: unknown) => error);
    expect(streamed).toBeInstanceOf(Error);
    const fits = await safeFetch(`${origin}/`, options);
    expect(await fits.text()).toBe("local");
  });
});

describe("safeFetch address ranges", () => {
  it.each(["2002:7f00:1::1", "2001:0:4136:e378:8000:63bf:3fff:fdd2", "64:ff9b:1::1", "fec0::1"])(
    "refuses the IPv6 literal %s",
    async (address) => {
      const refused = await safeFetch(`http://[${address}]/`, { allowedHosts: [address] }).catch(
        (error: unknown) => error
      );
      expect(refused).toBeInstanceOf(GuardError);
    }
  );
});
