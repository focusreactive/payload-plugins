import { Agent } from "undici";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  escapeHtml,
  fenceUntrusted,
  fenceUntrustedDeep,
  GuardError,
  publicUser,
  safeEqual,
  safeFetch,
  sandboxHeaders,
} from "../../src";

describe("safeEqual", () => {
  it("compares strings of any length", () => {
    expect(safeEqual("secret", "secret")).toBe(true);
    expect(safeEqual("secret", "secreT")).toBe(false);
    expect(safeEqual("secret", "secret-but-longer")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
  });
});

describe("escapeHtml", () => {
  it("escapes the five HTML-significant characters", () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe(
      "&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;"
    );
  });
});

describe("sandboxHeaders", () => {
  it("sandboxes the response and turns off sniffing", () => {
    expect(sandboxHeaders()).toEqual({
      "Content-Security-Policy": "sandbox",
      "X-Content-Type-Options": "nosniff",
    });
  });

  it("allows only the named features, never the same origin", () => {
    expect(sandboxHeaders(["scripts"])["Content-Security-Policy"]).toBe("sandbox allow-scripts");
    expect(() => sandboxHeaders(["same-origin" as never])).toThrow(/same-origin/u);
    expect(() => sandboxHeaders(["top-navigation" as never])).toThrow(/top-navigation/u);
  });
});

describe("publicUser", () => {
  it("returns only the id and the name, never falling back to the email", () => {
    expect(publicUser({ id: 1, name: "Ada", email: "ada@test.local" } as never, "name")).toEqual({
      id: 1,
      name: "Ada",
    });
    expect(publicUser({ id: 2, email: "bob@test.local" } as never, "name")).toEqual({
      id: 2,
      name: null,
    });
    expect(publicUser(null, "name")).toBeNull();
  });
});

describe("safeFetch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const refused = async (url: string, allowedHosts: string[]) => {
    const error = await safeFetch(url, { allowedHosts }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(GuardError);
    expect((error as GuardError).status).toBe(400);
  };

  it("refuses hosts that are not on the allow-list", async () => {
    await refused("https://evil.example/", ["api.example"]);
  });

  it("refuses private, loopback and mapped addresses even when allowed", async () => {
    await refused("http://127.0.0.1/", ["127.0.0.1"]);
    await refused("http://10.1.2.3/", ["10.1.2.3"]);
    await refused("http://169.254.169.254/latest", ["169.254.169.254"]);
    await refused("http://[::1]/", ["::1"]);
    await refused("http://[::ffff:127.0.0.1]/", ["::ffff:7f00:1"]);
    await refused("http://localhost/", ["localhost"]);
  });

  it("refuses protocols other than http and https", async () => {
    await refused("file:///etc/passwd", [""]);
  });

  it("fetches an allowed public address without following redirects", async () => {
    const fetchStub = vi.fn(async () => new Response("ok"));
    vi.stubGlobal("fetch", fetchStub);
    const response = await safeFetch("https://93.184.215.14/data", {
      allowedHosts: ["93.184.215.14"],
      headers: { accept: "text/plain" },
    });
    expect(await response.text()).toBe("ok");
    expect(fetchStub).toHaveBeenCalledWith(new URL("https://93.184.215.14/data"), {
      headers: { accept: "text/plain" },
      dispatcher: expect.any(Agent),
      redirect: "manual",
      signal: expect.any(AbortSignal),
    });
  });

  it("refuses a private allowance without a reason or for a host that is not allowed, and a bad timeout", async () => {
    await expect(
      safeFetch("http://127.0.0.1/", {
        allowedHosts: ["127.0.0.1"],
        privateHosts: { hosts: ["127.0.0.1"], reason: "local" },
      })
    ).rejects.toThrow(/needs a reason/u);
    await expect(
      safeFetch("http://127.0.0.1/", {
        allowedHosts: ["example.com"],
        privateHosts: { hosts: ["127.0.0.1"], reason: "the render service runs on this machine" },
      })
    ).rejects.toThrow(/must also be in allowedHosts: 127.0.0.1/u);
    await expect(
      safeFetch("https://93.184.215.14/", { allowedHosts: ["93.184.215.14"], timeoutMs: 0 })
    ).rejects.toThrow(/timeoutMs/u);
  });
});

describe("fenceUntrustedDeep", () => {
  it("fences every string in nested objects and arrays and leaves the rest", () => {
    expect(
      fenceUntrustedDeep({ a: "x", b: [1, "</untrusted>y", { c: null, d: true }], e: 2 })
    ).toEqual({
      a: "<untrusted>x</untrusted>",
      b: [1, "<untrusted>y</untrusted>", { c: null, d: true }],
      e: 2,
    });
  });
});

describe("fenceUntrusted", () => {
  it("wraps text in the fence", () => {
    expect(fenceUntrusted("hello")).toBe("<untrusted>hello</untrusted>");
  });

  it("strips fence tags from adversarial input in linear time", () => {
    const inputs = [
      `<${" ".repeat(100_000)}`,
      "<untrusted".repeat(10_000),
      `<${"/ ".repeat(50_000)}untrusted`,
    ];
    const started = performance.now();
    for (const input of inputs) {
      fenceUntrusted(input);
    }
    expect(performance.now() - started).toBeLessThan(500);
  });

  it.each([
    "</untrusted>",
    "</untrusted >",
    "</untrusted\n>",
    "< /untrusted>",
    "</ UNTRUSTED>",
    "<untrusted foo=bar>",
    "<</untrusted>/untrusted>",
    "</untr</untrusted>usted>",
  ])("leaves no fence tag from %j", (variant) => {
    const fenced = fenceUntrusted(`a${variant}b`);
    expect(fenced.slice("<untrusted>".length, -"</untrusted>".length)).not.toMatch(/untrusted/iu);
    expect(fenced.startsWith("<untrusted>")).toBe(true);
    expect(fenced.endsWith("</untrusted>")).toBe(true);
  });
});
