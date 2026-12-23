import { createServer } from "node:http";
import type { IncomingMessage, Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { asPerson, carriedHeaders, fetchAsPerson, personHeadersOf } from "../src/personSession.js";

const servers: Server[] = [];

async function serve(redirectTo?: (own: string) => string) {
  const seen: IncomingMessage[] = [];
  const server = createServer((req, res) => {
    seen.push(req);
    const own = `http://localhost:${(server.address() as AddressInfo).port}`;

    if (redirectTo && req.url === "/mcp") res.writeHead(308, { location: redirectTo(own) });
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

const person = personHeadersOf(new Headers({ cookie: "token=t", host: "north.example" }));
const call = (url: string) =>
  asPerson(person, () => fetchAsPerson(`${url}/mcp`, { method: "POST", body: "{}" }));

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
    expect(seen[1].headers["x-content-agent-person-cookie"]).toBe("token=t");
  });

  it("does not follow a redirect to another site", async () => {
    const other = await serve();
    const { url } = await serve(() => `${other.url}/mcp`);

    await expect(call(url)).rejects.toThrow("mcpUrl");
    expect(other.seen).toHaveLength(0);
  });
});
