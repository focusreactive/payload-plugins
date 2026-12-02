import { initI18n } from "@payloadcms/translations";
import { de } from "@payloadcms/translations/languages/de";
import { en } from "@payloadcms/translations/languages/en";
import type { Config, Payload } from "payload";
import { afterEach, describe, expect, it, vi } from "vitest";

import { presetWhere } from "../src/data.js";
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

const fakePayload = (config: Config, presets?: number, enabled = ["pages"]) => {
  const warn = vi.fn();
  const payload = {
    config: { collections: [], globals: [], admin: {}, ...config },
    collections: {
      ...Object.fromEntries(
        ["pages", "posts"].map((slug) => [
          slug,
          { config: { enableQueryPresets: presets !== undefined && enabled.includes(slug) } },
        ])
      ),
      ...(presets === undefined ? {} : { "payload-query-presets": {} }),
    },
    count: vi.fn(async () => ({ totalDocs: presets ?? 0 })),
    logger: { warn },
  } as unknown as Payload;
  return { payload, warn };
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("adminKitPlugin", () => {
  it("with no options sets only custom.adminKit, translations and order, and leaves Nav unset", () => {
    const host = hostConfig();
    const plugin = adminKitPlugin();
    const config = plugin(host) as Config;

    expect(plugin.order).toBe(100);
    expect(config.admin?.components?.Nav).toBeUndefined();
    expect(config.admin?.components).toEqual(host.admin?.components);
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

  it("serves its strings in every supported language, with no translations of the project's own", async () => {
    const config = apply({}, {
      ...hostConfig(),
      i18n: { fallbackLanguage: "en", supportedLanguages: { en, de } },
    } as Config);

    const i18n = await initI18n({
      config: config.i18n as never,
      context: "api",
      language: "de",
    });

    expect(i18n.t("adminKit:navCount" as never, { count: 2 } as never)).toBe("2 items");
    expect(i18n.t("adminKit:quickCreateTitle" as never)).toBe("Create");
  });

  it("lets the project override a string in one language over the kit's", () => {
    const config = apply({}, {
      ...hostConfig(),
      i18n: {
        supportedLanguages: { en, de },
        translations: { de: { adminKit: { quickCreateTitle: "Erstellen" } } },
      },
    } as Config);
    const translations = config.i18n?.translations as Record<
      string,
      { adminKit: Record<string, string> }
    >;
    expect(translations.de?.adminKit.quickCreateTitle).toBe("Erstellen");
    expect(translations.de?.adminKit.workQueueTitle).toBe("Work queue");
    expect(translations.en?.adminKit.quickCreateTitle).toBe("Create");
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

  it("names a collection without query presets and looks up only the queues whose collection has them", async () => {
    const config = apply({
      queues: {
        review: { collection: "pages", preset: "In review", label: "In review" },
        todo: { collection: "posts", preset: "To do", label: "To do" },
      },
    });
    const { payload, warn } = fakePayload(config, 1);

    await config.onInit?.(payload);

    const messages = warn.mock.calls.map(([message]) => String(message));
    expect(messages).toEqual([expect.stringContaining('Set enableQueryPresets: true on "posts"')]);
    expect(vi.mocked(payload.count).mock.calls).toHaveLength(1);
    expect(vi.mocked(payload.count).mock.calls[0]?.[0]).toMatchObject({
      where: presetWhere({ collection: "pages", preset: "In review" }),
    });
  });

  it("warns about a preset title more than one shared preset carries", async () => {
    const config = apply({
      queues: { review: { collection: "pages", preset: "In review", label: "In review" } },
    });
    const { payload, warn } = fakePayload(config, 2);
    await config.onInit?.(payload);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("uses the oldest"));
  });

  it("warns that views need a sidebar to get a nav link, and names each unplaced view in a sidebar", async () => {
    const views: NonNullable<AdminKitOptions["views"]> = {
      reports: { path: "/reports", Component: "./R#R", label: "Reports", roles: ["admin"] },
    };

    const without = apply({ views });
    const first = fakePayload(without);
    await without.onInit?.(first.payload);
    expect(first.warn).toHaveBeenCalledWith(
      'admin-kit: views need sidebar to get a nav link: place { view: "reports" } in sidebar.sections.'
    );

    const withSidebar = apply({
      views,
      sidebar: { sections: [{ groups: [{ label: "Content", entries: [] }] }] },
    });
    const second = fakePayload(withSidebar);
    await withSidebar.onInit?.(second.payload);
    expect(second.warn).toHaveBeenCalledWith(expect.stringContaining('view "reports"'));
  });

  it("replaces the project's own Nav when sidebar is set, and says so", async () => {
    const host = {
      ...hostConfig(),
      admin: { ...hostConfig().admin, components: { Nav: "./MyNav#MyNav" } },
    } as Config;
    const config = apply(
      { sidebar: { sections: [{ groups: [{ label: "Content", entries: [] }] }] } },
      host
    );
    const { payload, warn } = fakePayload(config);

    await config.onInit?.(payload);

    expect(config.admin?.components?.Nav).toBe(`${RSC}#AdminKitNav`);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("replaced the project's admin.components.Nav (./MyNav#MyNav)")
    );
  });

  it("leaves the project's own Nav in place when no sidebar is set", async () => {
    const host = {
      ...hostConfig(),
      admin: { ...hostConfig().admin, components: { Nav: { path: "./MyNav", exportName: "Nav" } } },
    } as Config;
    const config = apply({ branding: { titleSuffix: "- Acme" } }, host);
    const { payload, warn } = fakePayload(config);

    await config.onInit?.(payload);

    expect(config.admin?.components?.Nav).toEqual({ path: "./MyNav", exportName: "Nav" });
    expect(warn).not.toHaveBeenCalled();
  });

  it("replaces the project's own Logo and Icon when branding sets them, and says so", async () => {
    const host = {
      ...hostConfig(),
      admin: {
        ...hostConfig().admin,
        components: {
          graphics: { Logo: "./Logo#Logo", Icon: { path: "./Icon", exportName: "Icon" } },
        },
      },
    } as Config;
    const image = { src: "/brand.svg", alt: "Acme" };
    const config = apply({ branding: { logo: image, icon: image } }, host);
    const { payload, warn } = fakePayload(config);

    await config.onInit?.(payload);

    expect(warn).toHaveBeenCalledWith(
      "admin-kit: replaced the project's admin.components.graphics.Logo (./Logo#Logo) because branding.logo is set. Remove branding.logo to keep that Logo."
    );
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("replaced the project's admin.components.graphics.Icon (./Icon)")
    );
  });

  it("does not warn about a Logo or Icon the project never set, or on a second run", async () => {
    const image = { src: "/brand.svg", alt: "Acme" };
    const host = { ...hostConfig(), admin: { components: {} } } as Config;
    const once = apply({ branding: { logo: image, icon: image } }, host);
    const twice = apply({ branding: { logo: image, icon: image } }, once);
    const first = fakePayload(once);
    const second = fakePayload(twice);

    await once.onInit?.(first.payload);
    await twice.onInit?.(second.payload);

    expect(first.warn).not.toHaveBeenCalledWith(expect.stringContaining("graphics"));
    expect(second.warn).not.toHaveBeenCalledWith(expect.stringContaining("graphics"));
  });

  it("registers the export a component reference resolves to, not a stale # in its path", () => {
    const config = apply({
      sidebar: {
        sections: [
          {
            groups: [
              {
                label: "Content",
                entries: [
                  { collection: "pages", icon: { path: "./icons#Old", exportName: "New" } },
                  { collection: "pages", icon: "./icons#Plain" },
                  { collection: "pages", icon: { path: "./icons#Inline" } },
                ],
              },
            ],
          },
        ],
      },
    });
    const paths = Object.values(config.admin?.dependencies ?? {}).map((entry) => entry.path);
    expect(paths).toEqual(["./icons#New", "./icons#Plain", "./icons#Inline"]);
  });

  it("logs nothing in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const config = apply({ branding: { accent: "#1a1a6e" } });
    const { payload, warn } = fakePayload(config, 0);
    await config.onInit?.(payload);
    expect(warn).not.toHaveBeenCalled();
  });
});
