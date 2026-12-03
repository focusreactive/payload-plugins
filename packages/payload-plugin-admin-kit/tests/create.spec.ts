import type { Config, SanitizedConfig, SanitizedPermissions } from "payload";
import { isValidElement, type ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/topbar/CreateLauncher.js", () => ({ CreateLauncher: () => null }));

const { CreateLauncher } = await import("../src/topbar/CreateLauncher.js");
const { CreateAction } = await import("../src/topbar/CreateAction.js");
const { applyTopBar, createWarnings } = await import("../src/topbar/config.js");
const { createItems } = await import("../src/topbar/items.js");

const config = {
  routes: { admin: "/admin", api: "/api" },
  collections: [
    { slug: "page", labels: { plural: "Pages", singular: "Page" } },
    { slug: "articles", labels: { plural: "Stories", singular: "Story" } },
    { slug: "media", labels: { plural: "Media", singular: "Media" } },
    { slug: "quoteRequests", labels: { plural: "Quote requests", singular: "Quote request" } },
  ],
} as unknown as SanitizedConfig;

const permissions = {
  collections: {
    page: { create: true, read: true, fields: {} },
    articles: { create: true, read: true, fields: {} },
    media: { create: false, read: true, fields: {} },
    quoteRequests: { read: true, fields: {} },
  },
  globals: {},
} as unknown as SanitizedPermissions;

const i18n = { language: "en", fallbackLanguage: "en", t: (key: string) => key } as never;

describe("createItems", () => {
  it("keeps the configured order and leaves out collections the viewer cannot create", () => {
    const items = createItems({
      config,
      permissions,
      roles: ["editor"],
      i18n,
      entries: ["articles", "media", "page", "quoteRequests"],
    });

    expect(items).toEqual([
      { slug: "articles", label: "Story" },
      { slug: "page", label: "Page" },
    ]);
  });

  it("respects an entry's roles and label, and drops unknown collections", () => {
    const entries = [
      { collection: "page", roles: ["admin"] },
      { collection: "articles", label: "Story or guide" },
      "missing",
    ];

    const editor = createItems({ config, permissions, roles: ["editor"], i18n, entries });
    const admin = createItems({ config, permissions, roles: ["admin"], i18n, entries });

    expect(editor).toEqual([{ slug: "articles", label: "Story or guide" }]);
    expect(admin.map((item) => item.slug)).toEqual(["page", "articles"]);
  });
});

describe("CreateAction", () => {
  const props = (adminKit: Record<string, unknown>) =>
    ({
      i18n,
      payload: { config: { ...config, custom: { adminKit } } },
      permissions,
      user: { id: 1, role: "editor" },
    }) as never;

  it("renders the launcher as a menu with the viewer's create items", () => {
    const element = CreateAction(
      props({ create: { collections: ["page", "media", "articles"] } })
    ) as ReactElement<{ collections: unknown; variant: string }>;

    expect(isValidElement(element)).toBe(true);
    expect(element.type).toBe(CreateLauncher);
    expect(element.props).toEqual({
      variant: "menu",
      collections: [
        { slug: "page", label: "Page" },
        { slug: "articles", label: "Story" },
      ],
    });
  });

  it("renders nothing when the viewer can create none of them", () => {
    expect(CreateAction(props({ create: { collections: ["media"] } }))).toBeNull();
  });
});

describe("applyTopBar", () => {
  const base = { admin: { components: { actions: ["./Existing#Action"] } } } as Config;

  it("changes nothing without search, create or sidebar", () => {
    expect(applyTopBar(base, {})).toBe(base);
  });

  it("appends search, theme and create after the project's actions, and registers the endpoint", () => {
    const applied = applyTopBar(base, {
      search: { sources: [{ collection: "page", fields: ["title"] }] },
      create: { collections: ["page"] },
    });

    expect(applied.admin?.components?.actions).toEqual([
      "./Existing#Action",
      "@focus-reactive/payload-plugin-admin-kit/rsc#SearchAction",
      "@focus-reactive/payload-plugin-admin-kit/rsc#ThemeAction",
      "@focus-reactive/payload-plugin-admin-kit/rsc#CreateAction",
    ]);
    expect(applied.endpoints?.map((endpoint) => [endpoint.method, endpoint.path])).toEqual([
      ["get", "/admin-kit/search"],
    ]);
  });

  it("adds only the theme toggle for a sidebar without search or create", () => {
    const applied = applyTopBar(base, { sidebar: { sections: [] } });

    expect(applied.admin?.components?.actions).toEqual([
      "./Existing#Action",
      "@focus-reactive/payload-plugin-admin-kit/rsc#ThemeAction",
    ]);
    expect(applied.endpoints ?? []).toEqual([]);
  });

  it("orders the actions Search, Theme, Settings, Create and registers each endpoint once", () => {
    const options = {
      search: { sources: [{ collection: "page", fields: ["title"] }] },
      create: { collections: ["page"] },
      settings: { entries: [{ collection: "users", icon: "./Icons#Users" }] },
      dashboard: { widgets: {}, layouts: { default: [] } },
    };

    const applied = applyTopBar(applyTopBar(base, options), options);

    expect(applied.admin?.components?.actions).toEqual([
      "./Existing#Action",
      "@focus-reactive/payload-plugin-admin-kit/rsc#SearchAction",
      "@focus-reactive/payload-plugin-admin-kit/rsc#ThemeAction",
      "@focus-reactive/payload-plugin-admin-kit/rsc#SettingsAction",
      "@focus-reactive/payload-plugin-admin-kit/rsc#CreateAction",
    ]);
    expect(applied.endpoints?.map((endpoint) => [endpoint.method, endpoint.path])).toEqual([
      ["get", "/admin-kit/search"],
      ["get", "/admin-kit/dashboard-settings"],
      ["post", "/admin-kit/dashboard-settings"],
    ]);
    expect(applied.admin?.dependencies).toEqual({
      "admin-kit:./Icons#Users": { path: "./Icons#Users", type: "component" },
    });
  });

  it("adds Settings with the dashboard alone, and with settings alone without the endpoint", () => {
    const dashboardOnly = applyTopBar(base, {
      dashboard: { widgets: {}, layouts: { default: [] } },
    });
    expect(dashboardOnly.admin?.components?.actions).toEqual([
      "./Existing#Action",
      "@focus-reactive/payload-plugin-admin-kit/rsc#SettingsAction",
    ]);
    expect(dashboardOnly.endpoints?.map((endpoint) => [endpoint.method, endpoint.path])).toEqual([
      ["get", "/admin-kit/dashboard-settings"],
      ["post", "/admin-kit/dashboard-settings"],
    ]);

    const settingsOnly = applyTopBar(base, { settings: { entries: [{ collection: "users" }] } });
    expect(settingsOnly.admin?.components?.actions).toEqual([
      "./Existing#Action",
      "@focus-reactive/payload-plugin-admin-kit/rsc#SettingsAction",
    ]);
    expect(settingsOnly.endpoints ?? []).toEqual([]);
  });

  it("does not add its actions twice when the plugin runs twice", () => {
    const options = { create: { collections: ["page"] } };

    const twice = applyTopBar(applyTopBar(base, options), options);

    expect(twice.admin?.components?.actions).toHaveLength(3);
  });
});

describe("createWarnings", () => {
  it("names a create entry on an unknown collection", () => {
    expect(createWarnings(config, { create: { collections: ["page", "missing"] } })).toEqual([
      expect.stringContaining('"missing"'),
    ]);
  });
});
