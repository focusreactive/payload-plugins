import { initI18n } from "@payloadcms/translations";
import { de } from "@payloadcms/translations/languages/de";
import { en } from "@payloadcms/translations/languages/en";
import type { Config, Option, Payload } from "payload";
import { afterEach, describe, expect, it, vi } from "vitest";

import { adminKitPlugin, metric, quickActions } from "../src/index";
import type { AdminKitOptions } from "../src/types";
import { brewlineTokens } from "./brewline-tokens";
import { ACCESS, accessFor } from "./gates";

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

const filterConstraints = ({ options }: { options: Option[] }) => options;

const withPresets = (): Config => ({
  ...hostConfig(),
  queryPresets: { access: {}, constraints: {}, filterConstraints },
  collections: [{ slug: "pages", enableQueryPresets: true, fields: [] }],
});

const apply = async (options: AdminKitOptions = {}, config = hostConfig()): Promise<Config> =>
  adminKitPlugin({ ...options, access: accessFor(options.views) })(config);

const lowSidebarInk = () => {
  const tokens = brewlineTokens();
  tokens.dark.sidebarInk = "#3a4a40";
  return tokens;
};

const fakePayload = (config: Config, presets?: number, enabled = ["pages"]) => {
  const warn = vi.fn();
  const payload = {
    config: {
      collections: [],
      globals: [],
      admin: {},
      ...config,
      i18n: { fallbackLanguage: "en", supportedLanguages: { en } },
    },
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
  it("with no options leaves the shell, the dashboard and the collections alone, and runs last", async () => {
    const host = hostConfig();
    const plugin = adminKitPlugin({ access: ACCESS });
    const config = await plugin(host);

    expect(plugin.order).toBe(100);
    expect(config.admin?.components?.Nav).toBeUndefined();
    expect(config.admin?.components).toEqual(host.admin?.components);
    expect(config.custom?.adminKit).toEqual({});
    expect(config.admin?.components?.graphics).toBe(host.admin?.components?.graphics);
    expect(config.admin?.components?.views).toBe(host.admin?.components?.views);
    expect(config.admin?.meta).toBe(host.admin?.meta);
    expect(config.admin?.dashboard).toBe(host.admin?.dashboard);
    expect(config.admin?.dependencies).toBeUndefined();
    expect(config.collections).toEqual(host.collections);
  });

  it("adds no endpoint of its own with no options, only the guard's list of capabilities", async () => {
    const { admin, collections, endpoints } = await apply();
    expect({ admin, collections }).toEqual({
      admin: hostConfig().admin,
      collections: hostConfig().collections,
    });
    expect(endpoints?.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "get /admin-kit/capabilities",
    ]);
  });

  it("refuses to install without a gate for every capability", async () => {
    const plugin = adminKitPlugin({ access: { search: ACCESS.search } } as never);
    await expect(plugin(hostConfig())).rejects.toThrow(/customizeDashboard/u);
  });

  it("wires the full option shape: shell, search, create, lists, settings, dashboard and tokens", async () => {
    const config = await apply(
      {
        roles: (user) => [String((user as { role?: string } | null)?.role ?? "")],
        branding: {
          tokens: brewlineTokens(),
          fonts: { body: "Inter, sans-serif" },
          radius: { s: 8, m: 12, l: 18 },
        },
        sidebar: {
          sections: [{ groups: [{ label: "Content", entries: [{ collection: "pages" }] }] }],
        },
        search: { sources: [{ collection: "pages", fields: ["title"] }] },
        create: { collections: ["pages"] },
        lists: { pages: { chips: { presets: ["Drafts"] } } },
        settings: { entries: [{ global: "site", roles: ["admin"] }] },
        dashboard: {
          widgets: {
            pages: metric({ label: "Pages", collection: "pages" }),
            create: quickActions({ label: "Create" }),
          },
          layouts: {
            default: [
              { widget: "pages", width: "small" },
              { widget: "create", width: "small" },
            ],
          },
        },
      },
      {
        ...withPresets(),
        collections: [
          { slug: "pages", enableQueryPresets: true, fields: [{ name: "title", type: "text" }] },
        ],
        globals: [{ slug: "site", fields: [] }],
      } as Config
    );

    const components = config.admin?.components;
    expect(JSON.stringify(components?.Nav)).toContain(`${RSC}#AdminKitNav`);
    expect(components?.actions).toEqual([
      `${RSC}#SearchAction`,
      `${RSC}#ThemeAction`,
      `${RSC}#SettingsAction`,
      `${RSC}#CreateAction`,
    ]);
    expect(config.endpoints?.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "get /admin-kit/capabilities",
      "get /admin-kit/search",
      "get /admin-kit/dashboard-settings",
      "post /admin-kit/dashboard-settings",
    ]);
    expect(components?.providers).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: `${RSC}#TokensStyle` })])
    );
    expect(components?.beforeDashboard).toEqual(
      expect.arrayContaining([expect.stringContaining(`${RSC}#DashboardHeader`)])
    );
    expect(Object.values(components?.views ?? {}).map((view) => view.path)).toEqual(["/host"]);
    expect(config.admin?.dashboard?.widgets?.map((widget) => widget.slug)).toEqual(
      expect.arrayContaining(["admin-kit-pages", "admin-kit-create"])
    );
    expect(
      config.collections?.find(({ slug }) => slug === "pages")?.admin?.components?.beforeListTable
    ).toEqual(expect.arrayContaining([expect.objectContaining({ path: `${RSC}#PresetChips` })]));
    expect(config.custom?.adminKit.settings).toEqual({
      entries: [{ global: "site", roles: ["admin"] }],
    });
    expect(config.custom?.adminKit.dashboard).not.toHaveProperty("gallery");
    expect(config.i18n?.translations?.en).toMatchObject({
      adminKit: expect.objectContaining({ aggregateOther: expect.any(String) }),
    });
  });

  it("merges its strings under adminKit and keeps the host's own", async () => {
    const config = await apply({}, {
      ...hostConfig(),
      i18n: { translations: { de: { adminKit: { navCount_one: "{{count}} Eintrag" } } } },
    } as Config);
    const translations = config.i18n?.translations as Record<
      string,
      { adminKit: Record<string, string> }
    >;
    expect(translations.en?.adminKit.settingsTitle).toBe("Settings");
    expect(translations.de?.adminKit.settingsReset).toBe("Reset to default");
    expect(translations.de?.adminKit.navCount_one).toBe("{{count}} Eintrag");
    expect(translations.de?.adminKit.navCount_other).toBe("{{count}} items");
  });

  it("serves its strings in every supported language, with no translations of the project's own", async () => {
    const config = await apply({}, {
      ...hostConfig(),
      i18n: { fallbackLanguage: "en", supportedLanguages: { en, de } },
    } as Config);

    const i18n = await initI18n({
      config: config.i18n as never,
      context: "api",
      language: "de",
    });

    expect(i18n.t("adminKit:navCount" as never, { count: 2 } as never)).toBe("2 items");
    expect(i18n.t("adminKit:widgetViewAll" as never)).toBe("View all");
    expect(i18n.t("adminKit:settingsDashboard" as never)).toBe("Dashboard");
  });

  it("lets the project override a string in one language over the kit's", async () => {
    const config = await apply({}, {
      ...hostConfig(),
      i18n: {
        supportedLanguages: { en, de },
        translations: { de: { adminKit: { widgetViewAll: "Alle ansehen" } } },
      },
    } as Config);
    const translations = config.i18n?.translations as Record<
      string,
      { adminKit: Record<string, string> }
    >;
    expect(translations.de?.adminKit.widgetViewAll).toBe("Alle ansehen");
    expect(translations.de?.adminKit.settingsTitle).toBe("Settings");
    expect(translations.en?.adminKit.widgetViewAll).toBe("View all");
  });

  it("throws on a duplicate group label", async () => {
    await expect(
      apply({
        sidebar: {
          sections: [
            { groups: [{ label: "Content", entries: [{ collection: "pages" }] }] },
            { groups: [{ label: "Content", entries: [] }] },
          ],
        },
      })
    ).rejects.toThrow(/Content/u);
  });

  it("puts icons and view components into admin.dependencies", async () => {
    const config = await apply({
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
      branding: { tokens: lowSidebarInk() },
      settings: { entries: [{ global: "missing" }] },
    };
    const config = await apply(options, { ...withPresets(), onInit: hostInit } as Config);
    const { payload, warn } = fakePayload(config, 0);

    await config.onInit?.(payload);

    expect(hostInit).toHaveBeenCalledWith(payload);
    const messages = warn.mock.calls.map(([message]) => String(message));
    expect(messages.some((message) => message.includes('"pages"'))).toBe(true);
    expect(messages.some((message) => message.includes("dark theme"))).toBe(true);
    expect(messages.some((message) => message.includes('preset "In review"'))).toBe(true);
    expect(messages.some((message) => message.includes('global "missing"'))).toBe(true);
  });

  it("throws at startup until the project says who may share a view", async () => {
    const queues = { review: { collection: "pages", preset: "In review", label: "In review" } };
    const lists = { pages: { chips: { presets: ["New"] } } };
    const startWith = (
      options: AdminKitOptions,
      queryPresets?: Partial<NonNullable<Config["queryPresets"]>>
    ) => apply(options, { ...withPresets(), queryPresets } as Config);

    const refusal = "Say who may share in queryPresets.filterConstraints";
    await expect(startWith({ queues })).rejects.toThrow(refusal);
    await expect(startWith({ lists })).rejects.toThrow(refusal);
    await expect(startWith({ queues }, { access: {}, constraints: {} })).rejects.toThrow(refusal);

    await expect(startWith({ queues }, { filterConstraints })).resolves.toBeDefined();
    await expect(startWith({ lists }, { access: { create: () => false } })).resolves.toBeDefined();
    await expect(startWith({})).resolves.toBeDefined();
  });

  it("throws at startup for a queue or chip list whose collection has no query presets", async () => {
    const review = { collection: "pages", preset: "In review", label: "In review" };
    await expect(apply({ queues: { review } })).rejects.toThrow(
      'admin-kit: queues.review reads shared query presets, so the "pages" collection needs enableQueryPresets: true.'
    );
    await expect(apply({ lists: { pages: { chips: { presets: ["New"] } } } })).rejects.toThrow(
      'admin-kit: lists.pages.chips reads shared query presets, so the "pages" collection needs enableQueryPresets: true.'
    );
    await expect(apply({ queues: { review } }, withPresets())).resolves.toBeDefined();
  });

  it("throws at startup for a queue that names no collection", async () => {
    await expect(
      apply({ queues: { todo: { collection: "post", preset: "To do", label: "To do" } } })
    ).rejects.toThrow('admin-kit: queues.todo names no collection "post". Use a collection slug.');
  });

  it("warns that views need a sidebar to get a nav link, and names each unplaced view in a sidebar", async () => {
    const views: NonNullable<AdminKitOptions["views"]> = {
      reports: { path: "/reports", Component: "./R#R", label: "Reports" },
    };

    const without = await apply({ views });
    const first = fakePayload(without);
    await without.onInit?.(first.payload);
    expect(first.warn).toHaveBeenCalledWith(
      'admin-kit: views need sidebar to get a nav link: place { view: "reports" } in sidebar.sections.'
    );

    const withSidebar = await apply({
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
    const config = await apply(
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
    const config = await apply({ branding: { titleSuffix: "- Acme" } }, host);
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
    const config = await apply({ branding: { logo: image, icon: image } }, host);
    const { payload, warn } = fakePayload(config);

    await config.onInit?.(payload);

    expect(warn).toHaveBeenCalledWith(
      "admin-kit: replaced the project's admin.components.graphics.Logo (./Logo#Logo) because branding.logo is set. Remove branding.logo to keep that Logo."
    );
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("replaced the project's admin.components.graphics.Icon (./Icon)")
    );
  });

  it("does not warn about a Logo or Icon the project never set", async () => {
    const image = { src: "/brand.svg", alt: "Acme" };
    const host = { ...hostConfig(), admin: { components: {} } } as Config;
    const once = await apply({ branding: { logo: image, icon: image } }, host);
    const { payload, warn } = fakePayload(once);

    await once.onInit?.(payload);

    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining("graphics"));
  });

  it("registers the export a component reference resolves to, not a stale # in its path", async () => {
    const config = await apply({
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
    const config = await apply({ branding: { tokens: lowSidebarInk() } });
    const { payload, warn } = fakePayload(config, 0);
    await config.onInit?.(payload);
    expect(warn).not.toHaveBeenCalled();
  });
});
