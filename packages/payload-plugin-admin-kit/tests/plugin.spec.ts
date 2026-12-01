import type { Config, Payload } from "payload";
import { afterEach, describe, expect, it, vi } from "vitest";

import { adminKitPlugin } from "../src/index.js";
import type { AdminKitOptions } from "../src/types.js";

const RSC = "@focus-reactive/payload-plugin-admin-kit/rsc";

const hostConfig = (): Config =>
  ({
    secret: "x",
    collections: [{ slug: "pages", fields: [] }],
    admin: {
      meta: { description: "Host" },
      components: { graphics: { Logo: "./Logo#Logo" }, views: { host: { path: "/host" } } },
      dashboard: { widgets: [{ slug: "host-widget", Component: "./W#W" }] },
    },
  }) as unknown as Config;

const apply = (options?: AdminKitOptions, config = hostConfig()) =>
  adminKitPlugin(options)(config) as Config;

const fakePayload = (config: Config, presets?: number) => {
  const warn = vi.fn();
  const payload = {
    config: { collections: [], globals: [], admin: {}, ...config },
    collections: presets === undefined ? {} : { "payload-query-presets": {} },
    count: vi.fn(async () => ({ totalDocs: presets ?? 0 })),
    logger: { warn },
  } as unknown as Payload;
  return { payload, warn };
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("adminKitPlugin", () => {
  it("with no options sets only Nav, custom.adminKit, translations and order", () => {
    const host = hostConfig();
    const plugin = adminKitPlugin();
    const config = plugin(host) as Config;

    expect(plugin.order).toBe(100);
    expect(config.admin?.components?.Nav).toBe(`${RSC}#AdminKitNav`);
    expect(config.custom?.adminKit).toEqual({});
    expect(config.admin?.components?.graphics).toBe(host.admin?.components?.graphics);
    expect(config.admin?.components?.views).toBe(host.admin?.components?.views);
    expect(config.admin?.meta).toBe(host.admin?.meta);
    expect(config.admin?.dashboard).toBe(host.admin?.dashboard);
    expect(config.admin?.dependencies).toBeUndefined();
    expect(config.collections).toBe(host.collections);
  });

  it("merges its strings under adminKit and keeps the host's own", () => {
    const config = apply({}, {
      ...hostConfig(),
      i18n: { translations: { de: { adminKit: { navCount_one: "{{count}} Eintrag" } } } },
    } as Config);
    const translations = config.i18n?.translations as Record<
      string,
      { adminKit: Record<string, string> }
    >;
    expect(translations.en?.adminKit.workQueueTitle).toBe("Work queue");
    expect(translations.de?.adminKit.navCount_one).toBe("{{count}} Eintrag");
    expect(translations.de?.adminKit.navCount_other).toBe("{{count}} items");
  });

  it("throws on a duplicate group label", () => {
    expect(() =>
      apply({
        sidebar: {
          sections: [
            { groups: [{ label: "Content", entries: [{ collection: "pages" }] }] },
            { groups: [{ label: "Content", entries: [] }] },
          ],
        },
      })
    ).toThrow(/Content/u);
  });

  it("puts icons and view components into admin.dependencies", () => {
    const config = apply({
      sidebar: {
        sections: [
          {
            groups: [
              {
                label: "Content",
                icon: "./icons#Folder",
                entries: [{ collection: "pages", icon: { path: "./icons", exportName: "Page" } }],
              },
            ],
          },
        ],
      },
      views: {
        team: {
          path: "/team",
          Component: "./Team#Team",
          label: "Team",
          roles: ["admin"],
          icon: "./icons#Team",
        },
      },
    });
    const paths = Object.values(config.admin?.dependencies ?? {}).map((entry) => entry.path);
    expect(paths).toEqual(
      expect.arrayContaining(["./icons#Folder", "./icons#Page", "./Team#Team", "./icons#Team"])
    );
    expect(config.admin?.components?.views?.["admin-kit-team"]).toMatchObject({ path: "/team" });
    expect(config.admin?.components?.views?.host).toEqual({ path: "/host" });
  });

  it("chains the host's onInit and logs each development warning", async () => {
    const hostInit = vi.fn();
    const options: AdminKitOptions = {
      sidebar: { sections: [{ groups: [{ label: "Content", entries: [] }] }] },
      queues: { review: { collection: "pages", preset: "In review", label: "In review" } },
      branding: { accent: "#1a1a6e" },
    };
    const config = apply(options, { ...hostConfig(), onInit: hostInit } as Config);
    const { payload, warn } = fakePayload(config, 0);

    await config.onInit?.(payload);

    expect(hostInit).toHaveBeenCalledWith(payload);
    const messages = warn.mock.calls.map(([message]) => String(message));
    expect(messages.some((message) => message.includes('"pages"'))).toBe(true);
    expect(messages.some((message) => message.includes("dark theme"))).toBe(true);
    expect(messages.some((message) => message.includes('preset "In review"'))).toBe(true);
  });

  it("names a queue whose collection has no query presets", async () => {
    const config = apply({
      queues: { review: { collection: "pages", preset: "In review", label: "In review" } },
    });
    const { payload, warn } = fakePayload(config);
    await config.onInit?.(payload);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("enableQueryPresets"));
  });

  it("warns about a preset title more than one shared preset carries", async () => {
    const config = apply({
      queues: { review: { collection: "pages", preset: "In review", label: "In review" } },
    });
    const { payload, warn } = fakePayload(config, 2);
    await config.onInit?.(payload);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("uses the oldest"));
  });

  it("logs nothing in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const config = apply({ branding: { accent: "#1a1a6e" } });
    const { payload, warn } = fakePayload(config, 0);
    await config.onInit?.(payload);
    expect(warn).not.toHaveBeenCalled();
  });
});
