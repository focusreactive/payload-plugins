import { afterEach, describe, expect, it, vi } from "vitest";

import { resolvePublishedVersion } from "./versions.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resolvePublishedVersion", () => {
  it("returns the exact version the template was built for", async () => {
    const requested: string[] = [];
    vi.stubGlobal("fetch", (url: string | URL) => {
      requested.push(url.toString());
      return Response.json({ version: "1.2.3" });
    });

    expect(await resolvePublishedVersion("@focus-reactive/payload-plugin-seo", "1.2.3")).toBe(
      "1.2.3"
    );
    expect(requested).toEqual([
      "https://registry.npmjs.org/@focus-reactive/payload-plugin-seo/1.2.3",
    ]);
  });

  it("fails instead of falling back to another version when the exact one is not on npm", async () => {
    const fetchMock = vi.fn(() => new Response("{}", { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(resolvePublishedVersion("some-plugin", "1.2.3")).rejects.toThrow(
      /some-plugin@1\.2\.3 is not published/u
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fails when the registry cannot be reached", async () => {
    vi.stubGlobal("fetch", () => {
      throw new Error("offline");
    });

    await expect(resolvePublishedVersion("some-plugin", "1.2.3")).rejects.toThrow("offline");
  });
});
