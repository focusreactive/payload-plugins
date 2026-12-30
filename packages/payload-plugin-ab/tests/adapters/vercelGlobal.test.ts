import { createClient } from "@vercel/global-config";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { vercelGlobalAdapter } from "../../src/adapters/vercelGlobal";

vi.mock("@vercel/global-config", () => ({ createClient: vi.fn() }));

const config = {
  configID: "ecfg_store",
  configURL: "https://global-config.vercel.com/ecfg_store?token=read-token",
  vercelRestAPIAccessToken: "rest-token",
};

const storedManifest = (manifest: unknown) => {
  const get = vi.fn().mockResolvedValue(manifest);
  vi.mocked(createClient).mockReturnValue({ get } as unknown as ReturnType<typeof createClient>);
  return get;
};

const respond = (status: number) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status }));

const sentBody = (fetchSpy: ReturnType<typeof respond>, call = 0) =>
  JSON.parse(fetchSpy.mock.calls[call]?.[1]?.body as string);

beforeEach(() => {
  vi.mocked(createClient).mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("vercelGlobalAdapter.write", () => {
  it("upserts the manifest through the Global Config REST API", async () => {
    storedManifest(undefined);
    const fetchSpy = respond(200);

    await vercelGlobalAdapter(config).write("/about", [{ bucket: "about--a" }]);

    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("https://api.vercel.com/v1/global-config/ecfg_store/items");
    expect(init?.method).toBe("PATCH");
    expect(init?.headers).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer rest-token",
    });
    expect(sentBody(fetchSpy)).toEqual({
      items: [
        { operation: "upsert", key: "ab-testing", value: { "/about": [{ bucket: "about--a" }] } },
      ],
    });
  });

  it("scopes the request to the team when teamID is set", async () => {
    storedManifest(undefined);
    const fetchSpy = respond(200);

    await vercelGlobalAdapter({ ...config, teamID: "team_1" }).write("/about", []);

    expect(fetchSpy.mock.calls[0]?.[0]).toBe(
      "https://api.vercel.com/v1/global-config/ecfg_store/items?teamId=team_1"
    );
  });

  it("reads the stored manifest consistently before merging into it", async () => {
    const get = storedManifest({ "/pricing": [{ bucket: "pricing--a" }] });
    const fetchSpy = respond(200);

    await vercelGlobalAdapter(config).write("/about", [{ bucket: "about--a" }]);

    expect(get).toHaveBeenCalledWith("ab-testing", { consistentRead: true });
    expect(sentBody(fetchSpy).items[0].value).toEqual({
      "/pricing": [{ bucket: "pricing--a" }],
      "/about": [{ bucket: "about--a" }],
    });
  });

  it("answers a visitor without a test when the store does not answer", async () => {
    vi.useFakeTimers();
    storedManifest({}).mockReturnValue(new Promise(() => {}));
    const answer = vercelGlobalAdapter(config).read("/about");
    await vi.advanceTimersByTimeAsync(3000);
    expect(await answer).toBeNull();
    vi.useRealTimers();
  });

  it("keeps what another server has changed since the last write", async () => {
    const get = storedManifest({ "/ended": [] });
    const fetchSpy = respond(200);
    const { write } = vercelGlobalAdapter(config);
    await write("/about", []);
    get.mockResolvedValue({ "/about": [], "/of-another-server": [] });
    await write("/pricing", []);
    expect(Object.keys(sentBody(fetchSpy, 1).items[0].value)).toEqual([
      "/about",
      "/of-another-server",
      "/pricing",
    ]);
  });

  it("rejects without writing when the stored manifest cannot be read", async () => {
    const get = storedManifest(undefined);
    get.mockRejectedValueOnce(new Error("Global Config unavailable"));
    const fetchSpy = respond(200);
    const { write } = vercelGlobalAdapter(config);

    await expect(write("/about", [{ bucket: "about--a" }])).rejects.toThrow(
      "Global Config unavailable"
    );
    expect(fetchSpy).not.toHaveBeenCalled();

    get.mockResolvedValueOnce({ "/pricing": [{ bucket: "pricing--a" }] });
    await write("/about", [{ bucket: "about--a" }]);

    expect(sentBody(fetchSpy).items[0].value).toEqual({
      "/pricing": [{ bucket: "pricing--a" }],
      "/about": [{ bucket: "about--a" }],
    });
  });

  it("rejects when the update fails", async () => {
    storedManifest(undefined);
    respond(403);

    await expect(vercelGlobalAdapter(config).write("/about", [])).rejects.toThrow(
      "Global Config update failed with status 403"
    );
  });
});

describe("vercelGlobalAdapter.read", () => {
  it("reads through a client for the configured URL", async () => {
    const get = storedManifest({ "/about": [{ bucket: "about--a" }] });
    const { read } = vercelGlobalAdapter({ ...config, manifestKey: "experiments" });

    expect(await read("/about")).toEqual([{ bucket: "about--a" }]);
    expect(await read("/about")).toEqual([{ bucket: "about--a" }]);
    expect(createClient).toHaveBeenCalledTimes(1);
    expect(createClient).toHaveBeenCalledWith(config.configURL);
    expect(get).toHaveBeenCalledWith("experiments", undefined);
  });

  it("returns null for a path that is not stored", async () => {
    storedManifest({ "/about": [{ bucket: "about--a" }] });
    expect(await vercelGlobalAdapter(config).read("/pricing")).toBeNull();
  });

  it("returns null when no manifest is stored", async () => {
    storedManifest(undefined);
    expect(await vercelGlobalAdapter(config).read("/about")).toBeNull();
  });

  it("ignores an entry that is not a list", async () => {
    storedManifest({ "/about": { bucket: "about--a" } });
    expect(await vercelGlobalAdapter(config).read("/about")).toBeNull();
  });

  it("returns null when the client throws", async () => {
    vi.mocked(createClient).mockImplementation(() => {
      throw new Error("Invalid connection string");
    });
    expect(await vercelGlobalAdapter(config).read("/about")).toBeNull();
  });

  it("creates one client for concurrent first reads", async () => {
    storedManifest({ "/about": [{ bucket: "about--a" }] });
    const { read } = vercelGlobalAdapter(config);

    await Promise.all([read("/about"), read("/about")]);

    expect(createClient).toHaveBeenCalledTimes(1);
  });

  it("retries creating the client after a failure", async () => {
    storedManifest({ "/about": [{ bucket: "about--a" }] });
    vi.mocked(createClient).mockImplementationOnce(() => {
      throw new Error("Invalid connection string");
    });
    const { read } = vercelGlobalAdapter(config);

    expect(await read("/about")).toBeNull();
    expect(await read("/about")).toEqual([{ bucket: "about--a" }]);
    expect(createClient).toHaveBeenCalledTimes(2);
  });
});

describe("vercelGlobalAdapter.clear", () => {
  it("removes the path and keeps the rest of the manifest", async () => {
    storedManifest({ "/about": [{ bucket: "about--a" }], "/pricing": [{ bucket: "pricing--a" }] });
    const fetchSpy = respond(200);

    await vercelGlobalAdapter(config).clear("/about");

    expect(sentBody(fetchSpy).items[0].value).toEqual({ "/pricing": [{ bucket: "pricing--a" }] });
  });
});

describe("vercelGlobalAdapter config", () => {
  it("warns about every missing field", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    vercelGlobalAdapter({ configID: "", configURL: "", vercelRestAPIAccessToken: "" });

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(
        "vercelGlobalAdapter: missing configID, configURL, vercelRestAPIAccessToken"
      )
    );
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("GLOBAL_CONFIG"));
  });

  it("stays quiet when the config is complete", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    vercelGlobalAdapter(config);

    expect(warn).not.toHaveBeenCalled();
  });
});
