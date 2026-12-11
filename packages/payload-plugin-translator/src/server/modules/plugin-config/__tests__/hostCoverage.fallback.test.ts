import { afterEach, describe, expect, it, vi } from "vitest";

import type { Route } from "../Route.types.js";

const plugin: Route[] = [
  { method: "get", path: "/translator/list-state/:collection_slug" },
  { method: "post", path: "/translator/enqueue" },
];
const host: Route[] = [{ method: "get", path: "/translator/:rest*" }];

afterEach(() => {
  vi.doUnmock("node:module");
  vi.doUnmock("../loadPathMatcher.js");
  vi.resetModules();
  vi.restoreAllMocks();
});

describe("a matcher that cannot be loaded", () => {
  it("skips the comparison and keeps every plugin route", async () => {
    vi.resetModules();
    vi.doMock("node:module", () => ({
      createRequire: () => {
        throw new Error("cannot resolve payload");
      },
    }));
    const { withoutRoutesTheHostOverrides } = await import("../hostCoverage.js");

    const kept = withoutRoutesTheHostOverrides(plugin, host, "/translator");

    expect(kept).toEqual(plugin);
  });

  it("boots, and warns once through payload.logger at onInit instead of refusing startup", async () => {
    vi.resetModules();
    vi.doMock("../loadPathMatcher.js", () => ({ loadPathMatcher: () => undefined }));
    const { boot } = await import("./bootWith.js");
    const warn = vi.fn();
    const payload = { collections: { posts: {} }, logger: { warn, error: vi.fn() } } as never;

    const config = await boot({ host: { endpoints: [{ method: "get", path: "/mine" }] as never } });
    await config.onInit?.(payload);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toMatch(/host endpoints were not compared/u);
  }, 30_000);
});

describe("the loader's anchors", () => {
  it("finds Payload from the plugin's own location when the working directory is not the app", async () => {
    const cwd = vi.spyOn(process, "cwd").mockReturnValue("/");
    vi.resetModules();
    const { loadPathMatcher } = await import("../loadPathMatcher.js");

    expect(loadPathMatcher()).toBeTypeOf("function");
    cwd.mockRestore();
  });
});
