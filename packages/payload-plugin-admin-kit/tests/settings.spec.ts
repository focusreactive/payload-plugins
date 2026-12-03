// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { SanitizedPermissions } from "payload";
import { createElement, isValidElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminKitOptions, DashboardOptions } from "../src/types.js";

const access = vi.hoisted(() => ({
  readable: ["quoteRequests", "page"] as string[],
  permissionsFor: (readable: string[]) =>
    ({
      collections: Object.fromEntries(readable.map((slug) => [slug, { read: true }])),
      globals: { siteSettings: { read: true } },
    }) as unknown as SanitizedPermissions,
}));
const { permissionsFor } = access;
const ui = vi.hoisted(() => ({
  refresh: vi.fn(),
  push: vi.fn(),
  pathname: "/admin",
  toastError: vi.fn(),
}));

vi.mock("payload", async (original) => ({
  ...(await original<typeof import("payload")>()),
  getAccessResults: vi.fn(async () => access.permissionsFor(access.readable)),
}));
vi.mock("@payloadcms/ui/elements/RenderServerComponent", () => ({
  RenderServerComponent: ({ Component }: { Component: string }) => `icon:${Component}`,
}));
vi.mock("next/navigation.js", () => ({
  useRouter: () => ({ push: ui.push, refresh: ui.refresh }),
  usePathname: () => ui.pathname,
}));
vi.mock("@payloadcms/ui", () => ({
  toast: { error: ui.toastError },
  useConfig: () => ({ config: { routes: { admin: "/admin" } } }),
  useTranslation: () => ({
    t: (key: string, values?: Record<string, string>) =>
      values?.widgets ? `${key}:${values.widgets}` : key,
  }),
}));
// jsdom has no <dialog> behaviour.
HTMLDialogElement.prototype.showModal = function showModal() {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close = function close() {
  this.removeAttribute("open");
  this.dispatchEvent(new Event("close"));
};

const factories = await import("../src/dashboard/factories.js");
const { settingsEndpoint } = await import("../src/settings/endpoint.js");
const { settingsWarnings } = await import("../src/settings/entries.js");
const { SettingsAction } = await import("../src/topbar/SettingsAction.js");
const { SettingsLauncher } = await import("../src/topbar/SettingsLauncher.js");

const WORKFLOWS = "workflows-plugin";

const dashboard: DashboardOptions = {
  widgets: {
    quotes: factories.metric({
      label: "Quote requests",
      description: "New this period",
      collection: "quoteRequests",
    }),
    pages: factories.metric({ label: "Pages updated", collection: "page" }),
    trend: factories.timeSeries({ label: "Trend", collection: "page", date: "updatedAt" }),
    team: factories.breakdown({ label: "Team", collection: "users", groupBy: "role" }),
    sales: factories.custom({ label: "Sales", Component: "./Sales#Sales", roles: ["sales"] }),
  },
  layouts: {
    default: [
      { widget: "quotes", width: "small" },
      { widget: "pages", width: "medium" },
      { payloadWidget: WORKFLOWS, width: "full" },
    ],
  },
};

const options: AdminKitOptions = {
  dashboard,
  settings: {
    entries: [
      { collection: "users", description: "Accounts and roles" },
      { collection: "redirects", roles: ["admin"] },
      { global: "siteSettings" },
    ],
  },
};

const config = (adminKit: AdminKitOptions = options) => ({
  routes: { admin: "/admin", api: "/api" },
  admin: {
    user: "users",
    dashboard: {
      widgets: [
        { slug: "admin-kit-quotes" },
        { slug: "admin-kit-pages", minWidth: "small" },
        { slug: "admin-kit-trend" },
        { slug: WORKFLOWS, label: "Workflows", maxWidth: "full" },
      ],
    },
  },
  collections: [
    { slug: "users", labels: { plural: "Users", singular: "User" }, admin: {} },
    {
      slug: "redirects",
      labels: { plural: "Redirects", singular: "Redirect" },
      admin: { description: "Old URLs sent to new pages" },
    },
  ],
  globals: [{ slug: "siteSettings", label: "Site settings", admin: {} }],
  custom: { adminKit },
});

const i18n = { language: "en", fallbackLanguage: "en", t: (key: string) => key } as never;

const payloadWith = (saved?: unknown, adminKit?: AdminKitOptions) => ({
  config: config(adminKit),
  importMap: {},
  find: vi.fn(async () => ({ docs: saved === undefined ? [] : [{ value: saved }] })),
});

const user = { id: 7, collection: "users", role: "editor" };

const call = async (req: Record<string, unknown>) => {
  const response = await settingsEndpoint(options).handler(req as never);
  return { status: response.status, body: await response.json() };
};

beforeEach(() => {
  access.readable = ["quoteRequests", "page"];
  ui.pathname = "/admin";
  vi.clearAllMocks();
});

afterEach(cleanup);

describe("settingsEndpoint", () => {
  it("refuses a request without an admin user", async () => {
    const payload = payloadWith();
    expect((await call({ user: null, payload, i18n })).status).toBe(401);
    expect((await call({ user: { ...user, collection: "customers" }, payload, i18n })).status).toBe(
      401
    );
    expect(payload.find).not.toHaveBeenCalled();
  });

  it("lists the widgets the viewer may see, then the role's Payload widgets", async () => {
    access.readable = ["page"];
    const { status, body } = await call({ user, payload: payloadWith(), i18n });

    expect(status).toBe(200);
    expect(body.widgets).toEqual([
      {
        key: "pages",
        slug: "admin-kit-pages",
        label: "Pages updated",
        defaultWidth: "medium",
        minWidth: "small",
        maxWidth: "full",
      },
      {
        key: "trend",
        slug: "admin-kit-trend",
        label: "Trend",
        defaultWidth: "large",
        minWidth: "x-small",
        maxWidth: "full",
      },
      {
        key: WORKFLOWS,
        slug: WORKFLOWS,
        label: "Workflows",
        defaultWidth: "full",
        minWidth: "x-small",
        maxWidth: "full",
      },
    ]);
  });

  it("returns the role default as Payload builds it when nothing is saved", async () => {
    const payload = payloadWith();
    const { body } = await call({ user, payload, i18n });

    expect(body).toMatchObject({
      layout: [
        { id: "admin-kit-quotes-0", width: "small", minWidth: "x-small", maxWidth: "full" },
        { id: "admin-kit-pages-1", width: "medium", minWidth: "small", maxWidth: "full" },
        { id: `${WORKFLOWS}-2`, width: "full", minWidth: "x-small", maxWidth: "full" },
      ],
      roleDefaults: ["quotes", "pages", WORKFLOWS],
      newDefaults: [],
      saved: false,
      recorded: [],
    });
    expect(payload.find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "payload-preferences",
        limit: 1,
        depth: 0,
        where: {
          and: [
            { key: { equals: "dashboard-layout" } },
            { "user.relationTo": { equals: "users" } },
            { "user.value": { equals: 7 } },
          ],
        },
      })
    );
  });

  it("returns the saved layout and the role defaults that are new to it", async () => {
    const layouts = [{ id: "admin-kit-trend-5", width: "large" }];
    const { body } = await call({
      user,
      payload: payloadWith({ layouts, adminKit: { defaults: ["quotes"] } }),
      i18n,
    });

    expect(body).toMatchObject({
      layout: layouts,
      saved: true,
      recorded: ["quotes"],
      newDefaults: ["pages", WORKFLOWS],
    });
  });

  it("reads a malformed stored layout without failing", async () => {
    const layouts = [null, "x", { width: "small" }, { id: "admin-kit-trend-5", width: "large" }];
    const { status, body } = await call({
      user,
      payload: payloadWith({ layouts, adminKit: { defaults: {} } }),
      i18n,
    });

    expect(status).toBe(200);
    expect(body).toMatchObject({
      layout: [{ id: "admin-kit-trend-5", width: "large" }],
      saved: true,
      recorded: [],
      newDefaults: ["quotes", "pages", WORKFLOWS],
    });
  });

  it("treats a reset layout as the role default", async () => {
    const { body } = await call({
      user,
      payload: payloadWith({ layouts: null, adminKit: { defaults: ["quotes"] } }),
      i18n,
    });

    expect(body).toMatchObject({ saved: false, newDefaults: [] });
    expect(body.layout).toHaveLength(3);
  });
});

describe("SettingsAction", () => {
  const visibleEntities = { collections: ["users", "redirects"], globals: ["siteSettings"] };
  const props = (overrides: Record<string, unknown> = {}) =>
    ({
      i18n,
      payload: payloadWith(),
      permissions: permissionsFor(["users", "redirects", "quoteRequests", "page"]),
      user,
      visibleEntities,
      viewType: "list",
      ...overrides,
    }) as never;
  const launcherProps = async (overrides?: Record<string, unknown>) => {
    const element = (await SettingsAction(props(overrides))) as ReactElement<
      Record<string, unknown>
    > | null;
    return element && isValidElement(element) ? element.props : null;
  };
  const entryIds = async (overrides?: Record<string, unknown>) =>
    (((await launcherProps(overrides))?.entries ?? []) as { id: string }[]).map(
      (entry) => entry.id
    );

  it("shows the entries the viewer may open, with default labels and descriptions", async () => {
    const launched = await launcherProps();

    expect(launched?.entries).toEqual([
      {
        id: "settings-users",
        href: "/admin/collections/users",
        label: "Users",
        description: "Accounts and roles",
        icon: null,
      },
      {
        id: "settings-global-siteSettings",
        href: "/admin/globals/siteSettings",
        label: "Site settings",
        description: undefined,
        icon: null,
      },
    ]);
    expect(launched).toMatchObject({
      dashboard: true,
      hasNew: false,
      endpoint: "/api/admin-kit/dashboard-settings",
      preferencesEndpoint: "/api/payload-preferences/dashboard-layout",
    });
  });

  it("hides entries outside the viewer's roles, read permission or visible entities", async () => {
    expect(await entryIds()).not.toContain("settings-redirects");
    expect(await entryIds({ user: { ...user, role: "admin" } })).toContain("settings-redirects");
    expect(
      await entryIds({ user: { ...user, role: "admin" }, permissions: permissionsFor(["page"]) })
    ).toEqual(["settings-global-siteSettings"]);
    expect(
      await entryIds({
        user: { ...user, role: "admin" },
        visibleEntities: { collections: ["users"], globals: [] },
      })
    ).toEqual(["settings-users"]);
  });

  it("renders the entry's icon component", async () => {
    const payload = payloadWith(undefined, {
      settings: { entries: [{ collection: "users", icon: "./Icons#Users" }] },
    });
    const launched = await launcherProps({ payload });
    expect(launched?.entries).toEqual([expect.objectContaining({ icon: "icon:./Icons#Users" })]);
  });

  it("renders nothing when the viewer has no entry and no widget", async () => {
    const element = await SettingsAction(
      props({ permissions: permissionsFor([]), visibleEntities: { collections: [], globals: [] } })
    );
    expect(element).toBeNull();
  });

  it("reads the saved layout only on the dashboard, and marks new defaults there", async () => {
    const saved = { layouts: [{ id: "admin-kit-quotes-1", width: "small" }] };
    const elsewhere = payloadWith(saved);
    expect(await launcherProps({ payload: elsewhere })).toMatchObject({ hasNew: false });
    expect(elsewhere.find).not.toHaveBeenCalled();

    const home = payloadWith(saved);
    expect(await launcherProps({ payload: home, viewType: "dashboard" })).toMatchObject({
      hasNew: true,
    });
    expect(home.find).toHaveBeenCalledTimes(1);
  });
});

describe("settingsWarnings", () => {
  it("names unknown entities and entries also placed in the sidebar", () => {
    const warnings = settingsWarnings(config() as never, {
      settings: { entries: [{ collection: "users" }, { global: "missing" }] },
      sidebar: {
        sections: [{ groups: [{ label: "Team", entries: [{ collection: "users" }] }] }],
      },
    });
    expect(warnings).toEqual([
      expect.stringContaining('"users" is in both settings.entries and the sidebar'),
      expect.stringContaining('the global "missing", which does not exist'),
    ]);
  });
});

const state = (overrides: Record<string, unknown> = {}) => ({
  widgets: [
    {
      key: "quotes",
      slug: "admin-kit-quotes",
      label: "Quote requests",
      description: "New this period",
      defaultWidth: "small",
    },
    { key: "trend", slug: "admin-kit-trend", label: "Trend", defaultWidth: "large" },
  ],
  layout: [{ id: "admin-kit-quotes-0", width: "small", minWidth: "x-small", maxWidth: "full" }],
  roleDefaults: ["quotes"],
  newDefaults: [],
  saved: false,
  recorded: [],
  ...overrides,
});

const deferred = <T>() => {
  const handle: { settle?: (value: T) => void } = {};
  const promise = new Promise<T>((resolve) => {
    handle.settle = resolve;
  });
  return { promise, resolve: (value: T) => handle.settle?.(value) };
};

describe("SettingsLauncher", () => {
  type Reply = { status: number; body?: unknown } | Promise<{ status: number; body?: unknown }>;
  const serve = (settings: unknown, writes: Reply[] = []) => {
    const posted: unknown[] = [];
    globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        posted.push(JSON.parse(String(init.body)));
        const reply = await (writes.shift() ?? { status: 200 });
        return Response.json(reply.body ?? {}, { status: reply.status });
      }
      return Response.json(settings);
    }) as never;
    return posted;
  };

  const open = async (props: Record<string, unknown> = {}) => {
    render(
      createElement(SettingsLauncher, {
        entries: [
          {
            id: "settings-users",
            href: "/admin/collections/users",
            label: "Users",
            description: "Accounts and roles",
            icon: null,
          },
        ],
        dashboard: true,
        hasNew: false,
        endpoint: "/api/admin-kit/dashboard-settings",
        preferencesEndpoint: "/api/payload-preferences/dashboard-layout",
        ...props,
      })
    );
    const gear = screen.getByRole("button", { name: /settingsButton/u });
    act(() => {
      fireEvent.click(gear);
    });
    await screen.findAllByRole("switch");
    return gear;
  };

  it("opens with focus on the first control and closes on Escape back to the gear", async () => {
    serve(state());
    const gear = await open();

    expect(screen.getByRole("dialog").getAttribute("aria-labelledby")).toBe(
      screen.getByRole("heading", { level: 2 }).id
    );
    expect(document.activeElement).toBe(screen.getByRole("link", { name: /Users/u }));

    act(() => {
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });
    });
    expect(screen.getByRole("dialog", { hidden: true }).hasAttribute("open")).toBe(false);
    expect(document.activeElement).toBe(gear);
  });

  it("names every switch and its state", async () => {
    serve(state());
    await open();

    const switches = screen.getAllByRole("switch");
    expect(switches.map((item) => item.getAttribute("aria-checked"))).toEqual(["true", "false"]);
    expect(screen.getByRole("switch", { name: "Quote requests" })).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Trend" })).toBeTruthy();
    expect(
      screen.getByRole("switch", { name: "Quote requests" }).getAttribute("aria-describedby")
    ).toBeTruthy();
    expect(screen.getByText("New this period").id).toBe(
      screen.getByRole("switch", { name: "Quote requests" }).getAttribute("aria-describedby")
    );
  });

  it("writes the new layout with the recorded defaults and refreshes the dashboard", async () => {
    const posted = serve(state());
    await open();

    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: "Trend" }));
    });

    expect(posted).toEqual([
      {
        value: {
          layouts: [
            { id: "admin-kit-quotes-0", width: "small", minWidth: "x-small", maxWidth: "full" },
            expect.objectContaining({ id: expect.stringMatching(/^admin-kit-trend-\d+$/u) }),
          ],
          adminKit: { defaults: ["quotes", "trend"] },
        },
      },
    ]);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/payload-preferences/dashboard-layout",
      expect.objectContaining({ method: "POST", credentials: "include" })
    );
    await waitFor(() => expect(ui.refresh).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("switch", { name: "Trend" }).getAttribute("aria-checked")).toBe("true");
  });

  it("does not refresh when the modal is opened away from the dashboard", async () => {
    ui.pathname = "/admin/collections/page";
    serve(state());
    await open();

    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: "Trend" }));
    });
    expect(ui.refresh).not.toHaveBeenCalled();
  });

  it("reverts the switch and raises an error toast when the write fails", async () => {
    serve(state(), [{ status: 500 }]);
    await open();

    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: "Quote requests" }));
    });

    await waitFor(() => expect(ui.toastError).toHaveBeenCalledWith("adminKit:settingsSaveFailed"));
    expect(
      screen.getByRole("switch", { name: "Quote requests" }).getAttribute("aria-checked")
    ).toBe("true");
    expect(ui.refresh).not.toHaveBeenCalled();
  });

  it("refuses a second toggle while the first write is in flight", async () => {
    const { promise: pending, resolve: finish } = deferred<{ status: number }>();
    const posted = serve(state(), [pending]);
    await open();

    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: "Trend" }));
    });
    const section = screen.getByRole("switch", { name: "Trend" }).closest("section");
    expect(section?.getAttribute("aria-busy")).toBe("true");
    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: "Quote requests" }));
    });
    expect(posted).toHaveLength(1);

    await act(async () => {
      finish({ status: 200 });
      await pending;
    });
    expect(section?.getAttribute("aria-busy")).toBe("false");
  });

  it("resets to the role default and loads the state again", async () => {
    const posted = serve(state({ saved: true, recorded: ["quotes"] }));
    await open();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "adminKit:settingsReset" }));
    });

    expect(posted).toEqual([{ value: { layouts: null, adminKit: { defaults: ["quotes"] } } }]);
    await waitFor(() =>
      expect(
        (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(
          ([url]) => url === "/api/admin-kit/dashboard-settings"
        )
      ).toHaveLength(2)
    );
    expect(ui.refresh).toHaveBeenCalled();
  });

  it("keeps the switches and Reset busy until the reload after Reset lands", async () => {
    const reload = deferred<unknown>();
    const saved = state({
      saved: true,
      recorded: ["quotes"],
      layout: [
        { id: "admin-kit-quotes-0", width: "small", minWidth: "x-small", maxWidth: "full" },
        { id: "admin-kit-trend-1", width: "large", minWidth: "x-small", maxWidth: "full" },
      ],
    });
    const posted: unknown[] = [];
    let gets = 0;
    globalThis.fetch = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        posted.push(JSON.parse(String(init.body)));
        return Response.json({}, { status: 200 });
      }
      gets += 1;
      return Response.json(gets === 1 ? saved : await reload.promise);
    }) as never;
    await open();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "adminKit:settingsReset" }));
    });
    const quotes = screen.getByRole("switch", { name: "Quote requests" });
    expect(quotes.getAttribute("aria-disabled")).toBe("true");
    expect(
      (screen.getByRole("button", { name: "adminKit:settingsReset" }) as HTMLButtonElement).disabled
    ).toBe(true);
    await act(async () => {
      fireEvent.click(quotes);
    });

    await act(async () => {
      reload.resolve(state());
      await reload.promise;
    });
    await waitFor(() =>
      expect(screen.getByRole("switch", { name: "Trend" }).getAttribute("aria-checked")).toBe(
        "false"
      )
    );
    expect(posted).toEqual([{ value: { layouts: null, adminKit: { defaults: ["quotes"] } } }]);
    expect(quotes.getAttribute("aria-disabled")).toBeNull();
  });

  it("loads the state again on every reopen, so a layout saved elsewhere is not overwritten", async () => {
    const quotesOnly = [
      { id: "admin-kit-quotes-0", width: "small", minWidth: "x-small", maxWidth: "full" },
    ];
    let server: unknown = state({ saved: true, layout: quotesOnly, recorded: ["quotes"] });
    const posted: unknown[] = [];
    globalThis.fetch = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        posted.push(JSON.parse(String(init.body)));
        return Response.json({}, { status: 200 });
      }
      return Response.json(server);
    }) as never;
    const gear = await open();
    act(() => {
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });
    });

    const trend = {
      id: "admin-kit-trend-9",
      width: "large",
      minWidth: "x-small",
      maxWidth: "full",
    };
    server = state({ saved: true, layout: [...quotesOnly, trend], recorded: ["quotes", "trend"] });
    act(() => {
      fireEvent.click(gear);
    });
    await waitFor(() =>
      expect(screen.getByRole("switch", { name: "Trend" }).getAttribute("aria-checked")).toBe(
        "true"
      )
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: "Quote requests" }));
    });

    expect(posted).toEqual([
      { value: { layouts: [trend], adminKit: { defaults: ["quotes", "trend"] } } },
    ]);
  });

  it("loads again after a write that a reopen read past", async () => {
    const { promise: pending, resolve: finish } = deferred<{ status: number }>();
    const trend = {
      id: "admin-kit-trend-9",
      width: "large",
      minWidth: "x-small",
      maxWidth: "full",
    };
    let server: unknown = state();
    let gets = 0;
    globalThis.fetch = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        await pending;
        server = state({ saved: true, layout: [trend], recorded: ["quotes", "trend"] });
        return Response.json({}, { status: 200 });
      }
      gets += 1;
      return Response.json(server);
    }) as never;
    const gear = await open();

    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: "Trend" }));
    });
    act(() => {
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });
    });
    act(() => {
      fireEvent.click(gear);
    });
    await waitFor(() => expect(gets).toBe(2));

    await act(async () => {
      finish({ status: 200 });
      await pending;
    });
    await waitFor(() => expect(gets).toBe(3));
    await waitFor(() =>
      expect(screen.getByRole("switch", { name: "Trend" }).getAttribute("aria-checked")).toBe(
        "true"
      )
    );
  });

  it("drops a load that a newer load has overtaken", async () => {
    const first = deferred<unknown>();
    const fresh = state({ layout: [] });
    let gets = 0;
    globalThis.fetch = vi.fn(async () => {
      gets += 1;
      return Response.json(gets === 1 ? await first.promise : fresh);
    }) as never;
    render(
      createElement(SettingsLauncher, {
        entries: [],
        dashboard: true,
        hasNew: false,
        endpoint: "/api/admin-kit/dashboard-settings",
        preferencesEndpoint: "/api/payload-preferences/dashboard-layout",
      })
    );
    const gear = screen.getByRole("button", { name: /settingsButton/u });
    act(() => {
      fireEvent.click(gear);
    });
    act(() => {
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    });
    act(() => {
      fireEvent.click(gear);
    });
    await waitFor(() =>
      expect(
        screen.getByRole("switch", { name: "Quote requests" }).getAttribute("aria-checked")
      ).toBe("false")
    );

    await act(async () => {
      first.resolve(state());
      await first.promise;
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(
      screen.getByRole("switch", { name: "Quote requests" }).getAttribute("aria-checked")
    ).toBe("false");
  });

  it("keeps Reset off while the role default is in use", async () => {
    serve(state());
    await open();
    expect(
      (screen.getByRole("button", { name: "adminKit:settingsReset" }) as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it("names new role defaults, marks the gear, and clears both once toggled", async () => {
    serve(
      state({
        saved: true,
        layout: [],
        newDefaults: ["quotes"],
      })
    );
    await open({ hasNew: true });

    expect(screen.getByText("adminKit:settingsNew:Quote requests")).toBeTruthy();
    expect(screen.getByRole("button", { name: "adminKit:settingsButtonNew" })).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: /Quote requests/u }));
    });

    expect(screen.queryByText("adminKit:settingsNew:Quote requests")).toBeNull();
    expect(screen.getByRole("button", { name: "adminKit:settingsButton" })).toBeTruthy();
  });

  it("closes and navigates when an Administration link is followed", async () => {
    serve(state());
    await open();

    act(() => {
      fireEvent.click(screen.getByRole("link", { name: /Users/u }));
    });

    expect(ui.push).toHaveBeenCalledWith("/admin/collections/users");
    expect(screen.getByRole("dialog", { hidden: true }).hasAttribute("open")).toBe(false);
  });

  it("shows an error with Retry when the state does not load", async () => {
    globalThis.fetch = vi.fn(async () => Response.json({}, { status: 500 })) as never;
    render(
      createElement(SettingsLauncher, {
        entries: [],
        dashboard: true,
        hasNew: false,
        endpoint: "/api/admin-kit/dashboard-settings",
        preferencesEndpoint: "/api/payload-preferences/dashboard-layout",
      })
    );
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /settingsButton/u }));
    });

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "adminKit:settingsRetry" })).toBeTruthy();
  });
});
