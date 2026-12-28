import { createServer } from "node:http";
import type { IncomingMessage, Server } from "node:http";
import type { AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, describe, expect, it } from "vitest";
import { asPerson, carriedHeaders, fetchAsPerson, personHeadersOf } from "../src/personSession.js";

const servers: Server[] = [];

async function serve(
  redirectTo?: (own: string) => string,
  answer: { status?: number; proof?: string } = {}
) {
  const seen: IncomingMessage[] = [];
  const server = createServer((req, res) => {
    seen.push(req);
    const own = `http://localhost:${(server.address() as AddressInfo).port}`;

    if (redirectTo && req.url === "/mcp") res.writeHead(308, { location: redirectTo(own) });
    else
      res.writeHead(
        answer.status ?? 200,
        answer.proof ? { "x-content-agent-as-person": answer.proof } : {}
      );
    res.end("ok");
  });

  servers.push(server);
  await new Promise<void>((resolve) => {
    server.listen(0, resolve);
  });

  return { seen, url: `http://localhost:${(server.address() as AddressInfo).port}` };
}

afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

const headers = personHeadersOf(new Headers({ cookie: "token=t", host: "north.example" }));
const call = (url: string, needsProof = false) =>
  asPerson({ headers, needsProof }, () =>
    fetchAsPerson(`${url}/mcp`, { method: "POST", body: "{}" })
  );

describe("the login of the person in a call to the MCP endpoint", () => {
  it("arrives with the host of the chat request", async () => {
    const { seen, url } = await serve();

    await call(url);
    const headers = carriedHeaders(new Headers(seen[0].headers as Record<string, string>));

    expect(headers.get("cookie")).toBe("token=t");
    expect(headers.get("host")).toBe("north.example");
  });

  it("follows a redirect of the same site", async () => {
    const { seen, url } = await serve((own) => `${own}/mcp/`);

    expect((await call(url)).status).toBe(200);
    expect(seen[1].method).toBe("POST");
    expect(seen[1].headers.cookie).toBe("token=t");
  });

  it("does not follow a redirect to another site", async () => {
    const other = await serve();
    const { url } = await serve(() => `${other.url}/mcp`);

    await expect(call(url)).rejects.toThrow("mcpUrl");
    expect(other.seen).toHaveLength(0);
  });

  it("stops when the endpoint does not say that it runs the call as the person", async () => {
    const silent = await serve();
    const proven = await serve(undefined, { proof: "1" });

    await expect(call(silent.url, true)).rejects.toThrow("does not say that it runs the calls");
    expect((await call(proven.url, true)).status).toBe(200);
  });

  it("tells a refused login from a refused key", async () => {
    const login = await serve(undefined, { status: 401, proof: "0" });
    const key = await serve(undefined, { status: 401 });

    await expect(call(login.url, true)).rejects.toThrow("not the login of the person");
    expect((await call(key.url, true)).status).toBe(401);
  });

  it("stays with its own call when several people call at the same time", async () => {
    const { seen, url } = await serve();
    const people = ["ann", "bob", "eve"];

    await Promise.all(
      people.map((name, place) =>
        asPerson({ headers: { cookie: name }, needsProof: false }, async () => {
          // The MCP client also waits before it sends, and other calls start in between.
          await sleep(10 * (people.length - place));
          await fetchAsPerson(`${url}/${name}`);
        })
      )
    );
    const sent = seen.map((request) => [request.url, request.headers.cookie]);

    expect(sent.sort()).toEqual(people.map((name) => [`/${name}`, name]));
  });
});
