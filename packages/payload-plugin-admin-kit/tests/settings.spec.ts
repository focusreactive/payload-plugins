// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { SanitizedPermissions } from "payload";
import { createElement, isValidElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminKitOptions, DashboardOptions } from "../src/types";

const permissionsFor = (readable: string[]) =>
  ({
    collections: Object.fromEntries(readable.map((slug) => [slug, { read: true }])),
    globals: { siteSettings: { read: true } },
  }) as unknown as SanitizedPermissions;
const ui = vi.hoisted(() => ({
  refresh: vi.fn(),
  push: vi.fn(),
  pathname: "/admin",
  toastError: vi.fn(),
}));

const gate = vi.hoisted(() => ({ customize: true }));
vi.mock("../src/capabilities", () => ({ holds: async () => gate.customize }));
vi.mock("@payloadcms/ui/elements/RenderServerComponent", () => ({
  RenderServerComponent: ({ Component }: { Component: string }) => `icon:${Component}`,
}));
vi.mock("@payloadcms/next/rsc", () => ({}));
vi.mock("@payloadcms/next/client", () => ({}));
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

vi.mock("@focus-reactive/payload-plugin-guard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@focus-reactive/payload-plugin-guard")>()),
  caller: () => ({ find: async () => ({ docs: [] }) }),
}));

const factories = await import("../src/dashboard/factories");
const { dashboardState } = await import("../src/settings/endpoint");
const { settingsEntries, settingsWarnings } = await import("../src/settings/entries");
const { SettingsAction } = await import("../src/topbar/SettingsAction");
const { SettingsLauncher } = await import("../src/topbar/SettingsLauncher");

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

const payloadWith = (adminKit?: AdminKitOptions) => ({ config: config(adminKit), importMap: {} });

const user = { id: 7, collection: "users", role: "editor" };

const settingsState = ({
  kit = options,
  workflowsLabel = "Workflows",
  i18n: language = i18n,
}: {
  kit?: AdminKitOptions;
  workflowsLabel?: string | ((args: { t: (key: string) => string }) => string);
  i18n?: never;
}) => {
  const base = config(kit);
  const widgets = base.admin.dashboard.widgets.map((widget) =>
    widget.slug === WORKFLOWS ? { ...widget, label: workflowsLabel } : widget
  );
  const req = {
    user,
    i18n: language,
    payload: { config: { ...base, admin: { ...base.admin, dashboard: { widgets } } } },
  };
  return dashboardState({
    req,
    user,
    permissions: permissionsFor(["quoteRequests", "page"]),
    options: kit,
  } as never);
};

beforeEach(() => {
  ui.pathname = "/admin";
  vi.clearAllMocks();
});

afterEach(cleanup);

describe("SettingsAction", () => {
  const visibleEntities = { collections: ["users", "redirects"], globals: ["siteSettings"] };
  const props = (overrides: Record<string, unknown> = {}) =>
    ({
      i18n,
      payload: payloadWith(),
      permissions: permissionsFor(["users", "redirects", "quoteRequests", "page"]),
      req: { user },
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
    expect(launched).toEqual(
      expect.objectContaining({
        dashboard: true,
        hasNew: false,
        endpoint: "/api/admin-kit/dashboard-settings",
      })
    );
    expect(launched).not.toHaveProperty("preferencesEndpoint");
  });

  it("links a list that has a queue so that it opens without the queue", async () => {
    const payload = payloadWith({
      queues: { invited: { collection: "users", preset: "Invited", label: "Invited" } },
      settings: { entries: [{ collection: "users" }] },
    });

    expect((await launcherProps({ payload }))?.entries).toEqual([
      expect.objectContaining({ href: "/admin/collections/users?preset=&sort=" }),
    ]);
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
    const payload = payloadWith({
      settings: { entries: [{ collection: "users", icon: "./Icons#Users" }] },
    });
    const launched = await launcherProps({ payload });
    expect(launched?.entries).toEqual([expect.objectContaining({ icon: "icon:./Icons#Users" })]);
  });

  it("leaves the dashboard switches out without the customizeDashboard capability", async () => {
    gate.customize = false;
    expect(await launcherProps()).toMatchObject({ dashboard: false, entries: expect.any(Array) });
    expect(await launcherProps({ payload: payloadWith({ dashboard }) })).toBeNull();
    gate.customize = true;
  });

  it("renders nothing when the viewer has no entry and no widget", async () => {
    const element = await SettingsAction(
      props({ permissions: permissionsFor([]), visibleEntities: { collections: [], globals: [] } })
    );
    expect(element).toBeNull();
  });
});

describe("labels written as functions", () => {
  const german = {
    language: "de",
    fallbackLanguage: "en",
    t: (key: string) => `de:${key}`,
  } as never;

  it("names Payload widgets and kit widgets in the viewer's language", async () => {
    const { widgets } = await settingsState({
      i18n: german,
      kit: {
        dashboard: {
          ...dashboard,
          widgets: {
            ...dashboard.widgets,
            quotes: factories.metric({
              label: ({ t }: { t: (key: string) => string }) => t("kit:quotes"),
              description: ({ t }: { t: (key: string) => string }) => t("kit:quotesHint"),
              collection: "quoteRequests",
            } as never),
          },
        },
      },
      workflowsLabel: ({ t }) => t("workflows:title"),
    });
    const named = new Map(
      widgets.map(({ key, label, description }) => [key, [label, description]])
    );
    expect(named.get(WORKFLOWS)).toEqual(["de:workflows:title", undefined]);
    expect(named.get("quotes")).toEqual(["de:kit:quotes", "de:kit:quotesHint"]);
  });

  it("describes a collection in the viewer's language", () => {
    const [entry] = settingsEntries({
      config: {
        ...config(),
        collections: [
          {
            slug: "redirects",
            labels: { plural: ({ t }: { t: (key: string) => string }) => t("redirects:plural") },
            admin: { description: ({ t }: { t: (key: string) => string }) => t("redirects:hint") },
          },
        ],
      } as never,
      i18n: german,
      viewer: {
        options: { settings: { entries: [{ collection: "redirects" }] } },
        permissions: permissionsFor(["redirects"]),
        visibleEntities: { collections: ["redirects"], globals: [] },
        roles: [],
        openViews: new Set<string>(),
      },
      renderIcon: () => null,
    });
    expect(entry).toMatchObject({ label: "de:redirects:plural", description: "de:redirects:hint" });
  });
});

describe("the dashboard's widget list", () => {
  it("names the metrics each band shows", async () => {
    const { widgets } = await settingsState({
      kit: {
        dashboard: {
          ...dashboard,
          widgets: {
            ...dashboard.widgets,
            glance: factories.metrics({ label: "At a glance", items: ["quotes", "pages"] }),
          },
        },
      },
    });
    expect(widgets.find(({ key }) => key === "glance")?.items).toEqual(["quotes", "pages"]);
    expect(widgets.find(({ key }) => key === "quotes")).not.toHaveProperty("items");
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
  newDefaults: [] as string[],
  saved: false,
  recorded: [] as string[],
  ...overrides,
});

const deferred = <T>() => {
  const handle: { settle?: (value: T) => void } = {};
  const promise = new Promise<T>((resolve) => {
    handle.settle = resolve;
  });
  return { promise, resolve: (value: T) => handle.settle?.(value) };
};

type Intent = { intent: "show" | "hide" | "reset"; widget?: string };
type Settings = ReturnType<typeof state>;
type Reply = { status: number } | Promise<{ status: number }>;

const ENDPOINT = "/api/admin-kit/dashboard-settings";

const applyIntent = (current: Settings, { intent, widget }: Intent): Settings => {
  if (intent === "reset") {
    return { ...state(), recorded: current.roleDefaults };
  }
  const slug = `admin-kit-${widget}`;
  const kept = current.layout.filter((item) => !item.id.startsWith(`${slug}-`));
  return {
    ...current,
    layout:
      intent === "hide"
        ? kept
        : [...kept, { id: `${slug}-9`, width: "small", minWidth: "x-small", maxWidth: "full" }],
    saved: true,
    newDefaults: current.newDefaults.filter((key) => key !== widget),
  };
};

const serve = (initial: Settings, replies: Reply[] = [], loads: Promise<unknown>[] = []) => {
  const server = { current: initial, posted: [] as Intent[], gets: 0 };
  globalThis.fetch = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      const intent = JSON.parse(String(init.body)) as Intent;
      server.posted.push(intent);
      const reply = await (replies.shift() ?? { status: 200 });
      if (reply.status !== 200) {
        return Response.json({ error: "failed" }, { status: reply.status });
      }
      server.current = applyIntent(server.current, intent);
      return Response.json(server.current);
    }
    server.gets += 1;
    await loads.shift();
    return Response.json(server.current);
  }) as never;
  return server;
};

const checked = (name: string | RegExp) =>
  screen.getByRole("switch", { name }).getAttribute("aria-checked");

const textOf = (id: string | null) => document.querySelector(`[id="${id}"]`)?.textContent;

describe("SettingsLauncher", () => {
  const launch = (props: Record<string, unknown> = {}) => {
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
        endpoint: ENDPOINT,
        ...props,
      })
    );
    const gear = screen.getByRole("button", { name: /settingsButton/u });
    act(() => {
      fireEvent.click(gear);
    });
    return gear;
  };

  const open = async (props: Record<string, unknown> = {}) => {
    const gear = launch(props);
    await screen.findAllByRole("switch");
    return gear;
  };

  const escape = () =>
    act(() => {
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });
    });

  const band = {
    key: "glance",
    slug: "admin-kit-glance",
    label: "At a glance",
    defaultWidth: "full",
    items: ["quotes", "pages"],
  };
  const pages = {
    key: "pages",
    slug: "admin-kit-pages",
    label: "Pages updated",
    defaultWidth: "small",
  };
  const onDashboard = (...slugs: string[]) =>
    slugs.map((slug, index) => ({
      id: `${slug}-${index}`,
      width: "small",
      minWidth: "x-small",
      maxWidth: "full",
    }));
  const withBand = (...slugs: string[]) =>
    state({ widgets: [pages, ...state().widgets, band], layout: onDashboard(...slugs) });

  const listed = (name: string) =>
    within(screen.getByRole("list", { name }))
      .getAllByRole("switch")
      .map((item) => textOf(item.getAttribute("aria-labelledby")));
  const describedBy = (name: string) =>
    (screen.getByRole("switch", { name }).getAttribute("aria-describedby") ?? "")
      .split(" ")
      .filter(Boolean)
      .map((id) => document.querySelector(`#${id}`)?.textContent);

  const click = (name: string | RegExp) =>
    act(async () => {
      fireEvent.click(screen.getByRole("switch", { name }));
    });

  it("opens with focus on the first control and closes on Escape back to the gear", async () => {
    serve(state());
    const gear = await open();

    expect(screen.getByRole("dialog").getAttribute("aria-labelledby")).toBe(
      screen.getByRole("heading", { level: 2 }).id
    );
    expect(document.activeElement).toBe(screen.getByRole("link", { name: /Users/u }));

    escape();
    expect(screen.getByRole("dialog", { hidden: true }).hasAttribute("open")).toBe(false);
    expect(document.activeElement).toBe(gear);
  });

  it("lists what is on the dashboard first, under headings", async () => {
    serve(withBand("admin-kit-trend", "admin-kit-glance"));
    await open();

    const headings = screen.getAllByRole("heading", { level: 4 });
    expect(headings.map((heading) => heading.textContent)).toEqual([
      "adminKit:settingsOnDashboard",
      "adminKit:settingsAvailable",
    ]);
    expect(listed("adminKit:settingsOnDashboard")).toEqual(["Trend", "At a glance"]);
    expect(listed("adminKit:settingsAvailable")).toEqual(["Pages updated", "Quote requests"]);
  });

  it("leaves out a part with no widgets", async () => {
    serve(state({ layout: [] }));
    await open();
    expect(screen.getAllByRole("heading", { level: 4 }).map((item) => item.textContent)).toEqual([
      "adminKit:settingsAvailable",
    ]);
  });

  it("keeps the rows in place while the dialog is open, and sorts them on the next open", async () => {
    serve(withBand("admin-kit-glance"));
    const gear = await open();

    await click("Trend");
    await click("At a glance");
    await waitFor(() => expect(ui.refresh).toHaveBeenCalledTimes(2));
    expect(checked("Trend")).toBe("true");
    expect(listed("adminKit:settingsOnDashboard")).toEqual(["At a glance"]);
    expect(listed("adminKit:settingsAvailable")).toEqual([
      "Pages updated",
      "Quote requests",
      "Trend",
    ]);

    escape();
    act(() => {
      fireEvent.click(gear);
    });
    await waitFor(() => expect(listed("adminKit:settingsOnDashboard")).toEqual(["Trend"]));
  });

  it("says which band on the dashboard already shows a metric, as soon as the band is switched", async () => {
    serve(withBand("admin-kit-glance"));
    await open();

    expect(describedBy("Pages updated")).toEqual(["adminKit:settingsShownIn:At a glance"]);
    expect(describedBy("Quote requests")).toEqual([
      "New this period",
      "adminKit:settingsShownIn:At a glance",
    ]);
    expect(checked("Pages updated")).toBe("false");

    await click("At a glance");
    expect(describedBy("Pages updated")).toEqual([]);
  });

  it("names every switch and its state", async () => {
    serve(state());
    await open();

    const switches = screen.getAllByRole("switch");
    expect(switches.map((item) => item.getAttribute("aria-checked"))).toEqual(["true", "false"]);
    expect(
      screen.getByRole("switch", { name: "Quote requests" }).getAttribute("aria-describedby")
    ).toBe(screen.getByText("New this period").id);
    expect(screen.getByRole("switch", { name: "Trend" })).toBeTruthy();
  });

  it("flips the switch at once, posts the intent, and shows the server's answer", async () => {
    const write = deferred<{ status: number }>();
    const server = serve(state(), [write.promise]);
    await open();

    await click("Trend");
    expect(checked("Trend")).toBe("true");
    expect(server.posted).toEqual([{ intent: "show", widget: "trend" }]);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      ENDPOINT,
      expect.objectContaining({ method: "POST", credentials: "include" })
    );
    expect(ui.refresh).not.toHaveBeenCalled();

    server.current = state({ layout: [] });
    await act(async () => {
      write.resolve({ status: 200 });
      await write.promise;
    });

    await waitFor(() => expect(checked("Quote requests")).toBe("false"));
    expect(checked("Trend")).toBe("true");
    expect(ui.refresh).toHaveBeenCalledTimes(1);
  });

  it("keeps the switches responsive during a write and sends intents one after another", async () => {
    const first = deferred<{ status: number }>();
    const server = serve(state(), [first.promise]);
    await open();

    await click("Trend");
    await click("Quote requests");
    expect(checked("Trend")).toBe("true");
    expect(checked("Quote requests")).toBe("false");
    expect(
      screen.getByRole("switch", { name: "Quote requests" }).hasAttribute("aria-disabled")
    ).toBe(false);
    expect(server.posted).toEqual([{ intent: "show", widget: "trend" }]);

    await act(async () => {
      first.resolve({ status: 200 });
      await first.promise;
    });
    await waitFor(() =>
      expect(server.posted).toEqual([
        { intent: "show", widget: "trend" },
        { intent: "hide", widget: "quotes" },
      ])
    );
    await waitFor(() => expect(ui.refresh).toHaveBeenCalledTimes(2));
    expect(checked("Trend")).toBe("true");
    expect(checked("Quote requests")).toBe("false");
  });

  it("settles a switch toggled twice on the last answer", async () => {
    const first = deferred<{ status: number }>();
    const second = deferred<{ status: number }>();
    const server = serve(state(), [first.promise, second.promise]);
    await open();

    await click("Trend");
    await click("Trend");
    expect(checked("Trend")).toBe("false");

    await act(async () => {
      first.resolve({ status: 200 });
      await first.promise;
    });
    await waitFor(() => expect(ui.refresh).toHaveBeenCalledTimes(1));
    expect(server.posted).toHaveLength(2);
    expect(checked("Trend")).toBe("false");

    await act(async () => {
      second.resolve({ status: 200 });
      await second.promise;
    });
    await waitFor(() => expect(ui.refresh).toHaveBeenCalledTimes(2));
    expect(checked("Trend")).toBe("false");
  });

  it("raises an error toast and shows the server's state when the write fails", async () => {
    const server = serve(state(), [{ status: 500 }]);
    await open();

    await click("Quote requests");

    await waitFor(() => expect(checked("Quote requests")).toBe("true"));
    expect(ui.toastError).toHaveBeenCalledExactlyOnceWith("adminKit:settingsSaveFailed");
    expect(server.gets).toBe(2);
  });

  describe("a request that never answers", () => {
    const limits: AbortController[] = [];
    const expire = () => act(async () => limits.at(-1)?.abort(new Error("timed out")));
    const never = (init?: RequestInit) =>
      new Promise<never>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason as Error));
      });

    beforeEach(() => {
      limits.length = 0;
      vi.spyOn(AbortSignal, "timeout").mockImplementation(() => {
        const limit = new AbortController();
        limits.push(limit);
        return limit.signal;
      });
    });

    it("is cut off when it is a write: the dialog shows what was saved and the next intent goes out", async () => {
      const server = serve(state());
      const answer = globalThis.fetch;
      await open();
      globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
        await answer(url, init);
        return never(init);
      }) as never;

      await click("Trend");
      await click("Quote requests");
      expect(server.posted).toEqual([{ intent: "show", widget: "trend" }]);

      globalThis.fetch = answer;
      await expire();
      await waitFor(() => expect(server.gets).toBe(2));
      expect(server.posted).toHaveLength(2);
      expect(checked("Trend")).toBe("true");
      expect(checked("Quote requests")).toBe("false");
      expect(ui.toastError).toHaveBeenCalledTimes(1);
      expect(ui.refresh).toHaveBeenCalled();
    });

    it("offers Retry when it is the load", async () => {
      serve(state());
      const answer = globalThis.fetch;
      globalThis.fetch = vi.fn((_url: string, init?: RequestInit) => never(init)) as never;
      launch();
      await waitFor(() => expect(limits).toHaveLength(1));
      await expire();

      globalThis.fetch = answer;
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "adminKit:settingsRetry" }));
      });
      expect(checked("Quote requests")).toBe("true");
    });
  });

  it("does not refresh when the modal is opened away from the dashboard", async () => {
    ui.pathname = "/admin/collections/page";
    const server = serve(state());
    await open();

    await click("Trend");
    await waitFor(() => expect(server.posted).toHaveLength(1));
    await waitFor(() => expect(checked("Trend")).toBe("true"));
    expect(ui.refresh).not.toHaveBeenCalled();
  });

  it("resets to the role default in one round trip", async () => {
    const server = serve(
      state({
        saved: true,
        recorded: ["quotes"],
        layout: [
          { id: "admin-kit-quotes-0", width: "small", minWidth: "x-small", maxWidth: "full" },
          { id: "admin-kit-trend-1", width: "large", minWidth: "x-small", maxWidth: "full" },
        ],
      })
    );
    await open();
    expect(checked("Trend")).toBe("true");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "adminKit:settingsReset" }));
    });

    expect(server.posted).toEqual([{ intent: "reset" }]);
    await waitFor(() => expect(checked("Trend")).toBe("false"));
    expect(server.gets).toBe(1);
    expect(ui.refresh).toHaveBeenCalledTimes(1);
    expect(
      (screen.getByRole("button", { name: "adminKit:settingsReset" }) as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it("loads the state again on every reopen", async () => {
    const server = serve(state({ saved: true, recorded: ["quotes"] }));
    const gear = await open();
    escape();

    server.current = state({
      saved: true,
      recorded: ["quotes", "trend"],
      layout: [{ id: "admin-kit-trend-9", width: "large", minWidth: "x-small", maxWidth: "full" }],
    });
    act(() => {
      fireEvent.click(gear);
    });

    await waitFor(() => expect(checked("Trend")).toBe("true"));
    expect(checked("Quote requests")).toBe("false");
    expect(listed("adminKit:settingsOnDashboard")).toEqual(["Trend"]);
    expect(listed("adminKit:settingsAvailable")).toEqual(["Quote requests"]);
    expect(server.gets).toBe(2);
  });

  it("answers a reopen's load after a write still in flight", async () => {
    const write = deferred<{ status: number }>();
    const server = serve(state(), [write.promise]);
    const gear = await open();

    await click("Trend");
    escape();
    act(() => {
      fireEvent.click(gear);
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(server.gets).toBe(1);

    await act(async () => {
      write.resolve({ status: 200 });
      await write.promise;
    });
    await waitFor(() => expect(server.gets).toBe(2));
    expect(checked("Trend")).toBe("true");
  });

  it("applies loads in the order they were sent", async () => {
    const first = deferred<unknown>();
    const server = serve(state(), [], [first.promise]);
    const gear = launch({ entries: [] });
    act(() => {
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    });
    act(() => {
      fireEvent.click(gear);
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(server.gets).toBe(1);

    server.current = state({ layout: [] });
    await act(async () => {
      first.resolve(undefined);
      await first.promise;
    });
    await waitFor(() => expect(server.gets).toBe(2));
    await waitFor(() => expect(checked("Quote requests")).toBe("false"));
  });

  it("keeps Reset off while the role default is in use", async () => {
    serve(state());
    await open();
    expect(
      (screen.getByRole("button", { name: "adminKit:settingsReset" }) as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it("names new role defaults, marks the gear, and clears both as soon as one is toggled", async () => {
    const write = deferred<{ status: number }>();
    serve(state({ saved: true, layout: [], newDefaults: ["quotes"] }), [write.promise]);
    await open({ hasNew: true });

    expect(screen.getByText("adminKit:settingsNew:Quote requests")).toBeTruthy();
    expect(screen.getByRole("button", { name: "adminKit:settingsButtonNew" })).toBeTruthy();

    await click(/Quote requests/u);

    expect(screen.queryByText("adminKit:settingsNew:Quote requests")).toBeNull();
    expect(screen.getByRole("button", { name: "adminKit:settingsButton" })).toBeTruthy();

    await act(async () => {
      write.resolve({ status: 200 });
      await write.promise;
    });
    expect(screen.queryByText("adminKit:settingsNew:Quote requests")).toBeNull();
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
    launch({ entries: [] });

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "adminKit:settingsRetry" })).toBeTruthy();
  });
});
