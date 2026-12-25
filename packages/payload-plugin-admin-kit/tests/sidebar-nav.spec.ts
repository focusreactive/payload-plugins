// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { type ComponentProps, createElement, useSyncExternalStore } from "react";
import { renderToString } from "react-dom/server";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SidebarNav as SidebarNavComponent } from "../src/sidebar/SidebarNav";
import type { PersonalSidebar, ResolvedEntry, ResolvedSidebar } from "../src/types";

const place = { pathname: "/admin", preset: "" };
const ui = { folders: false };
const documentEvents: { mostRecentUpdate?: object } = {};
const setPreference = vi.fn(async () => undefined);
const toastError = vi.fn();
const request = vi.fn<typeof fetch>();
vi.stubGlobal("fetch", request);

const navRef = { current: null };
const menu = { open: false, settled: true, listeners: new Set<() => void>() };
const setNavOpen = (open: boolean) => {
  menu.open = open;
  for (const listener of menu.listeners) {
    listener();
  }
};

vi.mock("next/navigation.js", () => ({
  usePathname: () => place.pathname,
  useSearchParams: () => new URLSearchParams(place.preset ? { preset: place.preset } : {}),
}));
vi.mock("@payloadcms/ui", async () => {
  const { en } = await import("../src/translations");
  const texts = en as Record<string, string>;
  const t = (key: string, vars: Record<string, string | number> = {}) => {
    const name = key.replace("adminKit:", "");
    const text = texts[name] ?? texts[`${name}_${vars.count === 1 ? "one" : "other"}`] ?? key;
    return text.replaceAll(/\{\{(\w+)\}\}/gu, (_, variable: string) => String(vars[variable]));
  };
  return {
    toast: { error: (message: string) => toastError(message) },
    useConfig: () => ({
      config: {
        routes: { admin: "/admin" },
        admin: {
          routes: { account: "/account", browseByFolder: "/browse-by-folder", logout: "/logout" },
        },
        collections: [
          { slug: "pages", labels: { singular: "Page" } },
          { slug: "posts", labels: { singular: "Post" } },
        ],
        folders: { browseByFolder: ui.folders },
      },
    }),
    useDocumentEvents: () => documentEvents,
    useNav: () => ({
      navRef,
      setNavOpen,
      shouldAnimate: menu.settled,
      navOpen: useSyncExternalStore(
        (listener) => {
          menu.listeners.add(listener);
          return () => menu.listeners.delete(listener);
        },
        () => menu.open,
        () => true
      ),
    }),
    usePreferences: () => ({ setPreference }),
    useTranslation: () => ({ t, i18n: { language: "en", fallbackLanguage: "en" } }),
  };
});
vi.mock("../src/payload-compat.client", () => ({
  Link: ({ prefetch: _prefetch, ...props }: Record<string, unknown>) =>
    createElement("a", { "data-in-app": "", ...props }),
  PlainLink: (props: Record<string, unknown>) => createElement("a", props),
  SettingsMenuButton: ({ settingsMenu }: { settingsMenu: string[] }) => settingsMenu.join(""),
}));
Element.prototype.scrollIntoView = () => undefined;
document.addEventListener("click", (event) => event.preventDefault());

const pagesList = "/admin/collections/pages";
const entry = (slug: string, label: string, rest: Partial<ResolvedEntry> = {}): ResolvedEntry => ({
  id: `nav-${slug}`,
  href: `/admin/collections/${slug}`,
  label,
  icon: null,
  active: "path",
  collection: slug,
  pin: `collection:${slug}`,
  ...rest,
});
const pages = entry("pages", "Pages", { href: `${pagesList}?preset=&sort=`, count: 12 });
const posts = entry("posts", "Posts");
const review = entry("queue-review", "In review", {
  href: `${pagesList}?preset=7`,
  active: { preset: "7" },
  collection: undefined,
  count: 3,
  pin: undefined,
});
const header = entry("header", "Header", { href: "/admin/globals/header", collection: undefined });
const sectionsOf = (content: ResolvedEntry[]): ResolvedSidebar["sections"] => [
  { groups: [{ id: "0-0", label: "Content", icon: null, entries: content }] },
  {
    title: "Administration",
    groups: [{ id: "1-0", label: "Settings", icon: null, entries: [header] }],
  },
];

const PINNED: PersonalSidebar = {
  readAt: 1,
  pins: ["collection:posts"],
  recents: [
    { collection: "pages", id: "4", title: "About us", href: `${pagesList}/4` },
    { collection: "posts", id: "9", title: "Launch", href: "/admin/collections/posts/9" },
  ],
};
const answer = (personal: Partial<PersonalSidebar>) =>
  request.mockResolvedValueOnce(Response.json({ ...PINNED, readAt: 2, ...personal }));

let SidebarNav: typeof SidebarNavComponent;

const loadPage = async () => {
  vi.resetModules();
  ({ SidebarNav } = await import("../src/sidebar/SidebarNav"));
};

const viewport = (wide: boolean) => {
  const listeners = new Set<() => void>();
  const query = {
    matches: wide,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  window.matchMedia = vi.fn(() => query) as unknown as typeof window.matchMedia;
  return (next: boolean) => {
    query.matches = next;
    for (const listener of listeners) {
      listener();
    }
  };
};

type NavProps = Partial<ComponentProps<typeof SidebarNavComponent>> & {
  personal?: PersonalSidebar;
  current?: ResolvedSidebar["current"];
};

const navigation = ({ personal, current, ...props }: NavProps = {}) => {
  const sections = sectionsOf([review, pages, posts]);
  return createElement(SidebarNav, {
    sidebar: Promise.resolve({ readAt: 1, sections, current, personal }),
    outline: sectionsOf([pages, posts]),
    viewer: { key: "users:1", name: "ann.lee@kit.test" },
    endpoint: "/api/admin-kit/sidebar",
    beforeLinks: null,
    afterLinks: null,
    settingsMenu: [],
    logoutButton: null,
    ...props,
  });
};

const goTo = (path: string) => {
  const [pathname = "", preset = ""] = path.split("?preset=");
  Object.assign(place, { pathname, preset });
};

const show = async (path: string, props: NavProps = { personal: PINNED }) => {
  cleanup();
  goTo(path);
  let page: ReturnType<typeof render> | undefined;
  await act(async () => {
    page = render(navigation(props));
  });
  return page as ReturnType<typeof render>;
};

const slowReads = () => {
  let answerWith: (sidebar: ResolvedSidebar) => void = () => undefined;
  const sidebar = new Promise<ResolvedSidebar>((resolve) => {
    answerWith = resolve;
  });
  const arrive = (rest: Partial<ResolvedSidebar> = {}) =>
    act(async () => {
      answerWith({ readAt: 1, sections: sectionsOf([review, pages, posts]), ...rest });
      await sidebar;
    });
  return { sidebar, arrive };
};

const aside = () => document.querySelector("aside") as HTMLElement;
const rail = () => within(screen.getByRole("navigation", { name: "Areas" }));
const panel = () => screen.getByRole("navigation", { name: "Links" });
const inPanel = () => within(panel());
const home = () => rail().getByRole("link", { name: "Home" });
const area = (name: RegExp) => rail().getByRole("button", { name });
const title = () => inPanel().getByRole("heading", { level: 2 }).textContent;
const list = () => document.querySelector(".admin-kit-sidebar__list") as HTMLElement;
const linksShown = () =>
  inPanel()
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));
const isOpen = () => !panel().hasAttribute("inert");
const byMouse = (target: Element) => act(async () => fireEvent.click(target, { detail: 1 }));
const byKeyboard = (target: Element) => act(async () => fireEvent.click(target));
const escape = () =>
  act(async () => fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" }));
const sent = () => request.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));

beforeEach(async () => {
  vi.clearAllMocks();
  request.mockImplementation(async () => Response.json(PINNED));
  viewport(true);
  menu.open = false;
  menu.settled = true;
  ui.folders = false;
  documentEvents.mostRecentUpdate = undefined;
  sessionStorage.clear();
  await loadPage();
});

afterEach(cleanup);

describe("areas and their panel", () => {
  it("shows Home on the dashboard: dashboard, queues, pins and recent documents", async () => {
    await show("/admin");

    expect(title()).toBe("Home");
    expect(linksShown()).toEqual([
      "/admin",
      review.href,
      posts.href,
      `${pagesList}/4`,
      "/admin/collections/posts/9",
    ]);
    expect(home().getAttribute("aria-current")).toBe("location");
    expect(home().getAttribute("aria-expanded")).toBe("true");
    expect(inPanel().getByRole("link", { current: "page" }).textContent).toBe("general:dashboard");
  });

  it("shows the area of the open page, with its own links and recent documents", async () => {
    await show(`${pagesList}/4`);

    expect(title()).toBe("Content");
    expect(linksShown()).toEqual([
      review.href,
      pages.href,
      posts.href,
      `${pagesList}/4`,
      "/admin/collections/posts/9",
    ]);
    expect(area(/^Content/u).getAttribute("aria-current")).toBe("location");
    expect(document.querySelector("#nav-pages")?.getAttribute("aria-current")).toBe("location");
  });

  it("switches the panel to another area without leaving the page, until the page changes", async () => {
    await show(pagesList);
    await byMouse(area(/^Settings/u));

    expect(title()).toBe("Settings");
    expect(area(/^Settings/u).getAttribute("aria-expanded")).toBe("true");
    expect(area(/^Content/u).getAttribute("aria-current")).toBe("location");

    await show("/admin/collections/posts");
    expect(title()).toBe("Content");
  });

  it("marks the queue whose preset the open list applies from preferences", async () => {
    await show(pagesList, { current: { path: pagesList, preset: "7" } });

    expect(inPanel().getByRole("link", { current: "page" }).id).toBe(review.id);
    expect(area(/^Content · In review \(3\), current/u)).toBeTruthy();
  });

  it("marks a queue chosen on its open list before the reads for it arrive", async () => {
    const page = await show(pagesList, { current: { path: pagesList, preset: "" } });
    goTo(review.href);
    page.rerender(navigation({ sidebar: slowReads().sidebar }));

    expect(inPanel().getByRole("link", { current: "page" }).id).toBe(review.id);
  });

  it("keeps the open page's mark when a page left behind answers late", async () => {
    await show("/admin");
    const left = slowReads();
    await show(pagesList, { sidebar: left.sidebar });
    await show(pagesList, { current: { path: pagesList, preset: "7" } });
    await left.arrive({ readAt: 0, current: { path: pagesList, preset: "" } });

    expect(inPanel().getByRole("link", { current: "page" }).id).toBe(review.id);
  });

  it("keeps the area picked while the first reads were on their way", async () => {
    const { sidebar, arrive } = slowReads();
    await show(pagesList, { sidebar });
    await byMouse(area(/^Settings/u));
    await arrive();

    expect(title()).toBe("Settings");
  });

  it("loads the page in full only to leave a queue for its plain list", async () => {
    const inApp = () => document.querySelector("#nav-pages")?.hasAttribute("data-in-app");

    await show(`${pagesList}?preset=7`);
    expect(inApp()).toBe(false);
    await show("/admin/collections/posts");
    expect(inApp()).toBe(true);
  });

  it("stays on the page when its own link is clicked, and still opens it in a new tab", async () => {
    const staysAt = async (path: string, name: RegExp) => {
      await show(path);
      const [link] = inPanel()
        .getAllByRole("link", { name })
        .filter((shown) => shown.getAttribute("aria-current") === "page");
      const stays = (init: MouseEventInit) => {
        let prevented: boolean | undefined;
        document.body.addEventListener("click", (event) => (prevented = event.defaultPrevented), {
          once: true,
        });
        fireEvent.click(link as Element, init);
        return prevented;
      };
      return [link?.hasAttribute("data-in-app"), stays({}), stays({ metaKey: true })];
    };

    expect(await staysAt("/admin", /dashboard/u)).toEqual([false, true, false]);
    expect(await staysAt(pagesList, /^Pages/u)).toEqual([false, true, false]);
    expect(await staysAt(`${pagesList}?preset=7`, /^In review/u)).toEqual([false, true, false]);
    expect(await staysAt(`${pagesList}/4`, /^About us/u)).toEqual([false, true, false]);
  });

  it("shows a queue's count on its area only while the queue's link is out of sight", async () => {
    const badge = () => area(/^Content/u).querySelector(".admin-kit-sidebar__badge")?.textContent;

    await show("/admin");
    expect(badge()).toBeUndefined();
    await byMouse(area(/^Settings/u));
    expect(badge()).toBe("3");
    await show(pagesList, { startCollapsed: true });
    expect(badge()).toBe("3");
  });

  it("names the sections and their areas, and gives an area without an icon a folder", async () => {
    await show("/admin");

    const administration = rail().getByRole("group", { name: "Administration" });
    expect(within(administration).getByRole("button").textContent).toBe("Settings");
    expect(rail().getAllByRole("group")).toHaveLength(1);
    expect(area(/^Settings/u).querySelector("svg")).not.toBeNull();
  });

  it("puts Browse by Folder under Dashboard when the project has it", async () => {
    ui.folders = true;
    await show("/admin/browse-by-folder/3");

    expect(linksShown().slice(0, 2)).toEqual(["/admin", "/admin/browse-by-folder"]);
    const folders = document.querySelector("#browse-by-folder");
    expect(folders?.getAttribute("aria-current")).toBe("location");
  });

  it("heads Home with the logo, or with its name when there is none", async () => {
    const logo = { src: "/logo.svg", srcDark: "/logo-dark.svg", alt: "Brewline" };

    await show("/admin", { logo });
    expect(inPanel().getAllByRole("img", { name: "Brewline" })).toHaveLength(2);
    await byMouse(area(/^Settings/u));
    expect(title()).toBe("Settings");
    expect(inPanel().queryByRole("img")).toBeNull();

    await show("/admin", {});
    expect(title()).toBe("Home");
    expect(document.querySelector("img")).toBeNull();
  });

  it("renders the project's own components and keeps its log out button", async () => {
    await show(pagesList, {
      beforeLinks: "before",
      afterLinks: "after",
      settingsMenu: ["settings"],
      logoutButton: "bye",
    });

    expect(list().firstElementChild?.textContent).toBe("before");
    expect(list().lastElementChild?.textContent).toBe("after");
    expect(rail().getByText(/settings/u)).toBeTruthy();
    expect(rail().getByText("bye")).toBeTruthy();
    expect(rail().queryByRole("link", { name: "authentication:logOut" })).toBeNull();

    await show(pagesList);
    const logout = rail().getByRole("link", { name: "authentication:logOut" });
    expect(logout.getAttribute("href")).toBe("/admin/logout");
    expect(rail().getByRole("link", { name: "Account, ann.lee@kit.test" }).textContent).toBe("AL");
  });
});

describe("collapsing", () => {
  const toggle = (name: string) => rail().getByRole("button", { name });

  it("renders collapsed on the server when the viewer left it so, and is never inert there", () => {
    const outline = sectionsOf([pages]);
    const sidebar = new Promise<never>(() => undefined);
    const tag = (startCollapsed: boolean) =>
      /<aside[^>]*>/u.exec(renderToString(navigation({ outline, sidebar, startCollapsed })))?.[0];

    expect(tag(true)).toContain("data-collapsed");
    expect(tag(false)).not.toContain("data-collapsed");
    expect(tag(true)).not.toContain("inert");
  });

  it("toggles, says so, and writes Payload's own nav preference", async () => {
    await show(pagesList);
    expect(toggle("Collapse sidebar").getAttribute("aria-expanded")).toBe("true");

    await byMouse(toggle("Collapse sidebar"));
    expect(aside().hasAttribute("data-collapsed")).toBe(true);
    expect(isOpen()).toBe(false);
    expect(title()).toBe("Content");
    expect(setPreference).toHaveBeenLastCalledWith("nav", { open: false }, true);

    await byMouse(toggle("Expand sidebar"));
    expect(isOpen()).toBe(true);
    expect(setPreference).toHaveBeenLastCalledWith("nav", { open: true }, true);
  });

  it("keeps the last choice on a page rendered before it was saved, for that viewer only", async () => {
    await show(pagesList);
    await byMouse(toggle("Collapse sidebar"));

    await show("/admin", { startCollapsed: false });
    expect(isOpen()).toBe(false);
    await show("/admin", { startCollapsed: false, viewer: { key: "users:2", name: "Bo" } });
    expect(isOpen()).toBe(true);
  });

  it("opens an area over the page, and closes it on a second click", async () => {
    await show(pagesList, { startCollapsed: true });
    await byMouse(area(/^Settings/u));

    expect(isOpen()).toBe(true);
    expect(title()).toBe("Settings");
    expect(setPreference).not.toHaveBeenCalled();

    await byMouse(area(/^Settings/u));
    expect(isOpen()).toBe(false);
  });

  it("moves the focus into a panel opened by keyboard, and Escape returns it to the area", async () => {
    await show(pagesList, { startCollapsed: true });
    await byKeyboard(area(/^Settings/u));
    await waitFor(() => expect(document.activeElement?.id).toBe(header.id));

    await escape();
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(area(/^Settings/u));
  });

  it("closes on a click or focus outside, and on following a link", async () => {
    await show(pagesList, { startCollapsed: true });
    const outside = [
      () => fireEvent.pointerDown(document.body),
      () => fireEvent.focusIn(document.body),
      () => fireEvent.click(document.querySelector(`#${header.id}`) as Element),
    ];

    for (const leave of outside) {
      await byMouse(area(/^Settings/u));
      expect(isOpen()).toBe(true);
      await act(async () => leave());
      expect(isOpen()).toBe(false);
    }
  });
});

describe("Home", () => {
  it("goes to the dashboard and shows its panel at once", async () => {
    await show(pagesList);
    expect(home().getAttribute("href")).toBe("/admin");
    await byMouse(home());

    expect(title()).toBe("Home");
    await show("/admin");
    expect(title()).toBe("Home");
  });

  it("opens over the page when collapsed, and stays open on the dashboard", async () => {
    await show(pagesList, { startCollapsed: true });
    await byMouse(home());
    expect([isOpen(), title()]).toEqual([true, "Home"]);

    await show("/admin", { startCollapsed: true });
    expect(isOpen()).toBe(true);
    expect(document.activeElement).toBe(document.body);

    await escape();
    expect(isOpen()).toBe(false);
    await show(pagesList, { startCollapsed: true });
    await show("/admin", { startCollapsed: true });
    expect(isOpen()).toBe(false);
  });

  it("takes the focus to the first link on arrival when it was pressed by keyboard", async () => {
    await show(pagesList, { startCollapsed: true });
    await byKeyboard(home());
    await show("/admin", { startCollapsed: true });

    expect(document.activeElement).toBe(inPanel().getAllByRole("link")[0]);
  });

  it("only opens and closes the panel on the dashboard itself", async () => {
    await show("/admin", { startCollapsed: true });

    expect(fireEvent.click(home(), { detail: 1 })).toBe(false);
    expect(isOpen()).toBe(true);
    await byMouse(home());
    expect(isOpen()).toBe(false);
  });
});

describe("under 1024 px", () => {
  beforeEach(() => {
    viewport(false);
  });

  it("is inert until Payload's menu button opens it, whatever the collapsed state", async () => {
    await show(pagesList, { startCollapsed: true });
    expect(aside().hasAttribute("inert")).toBe(true);

    await act(async () => setNavOpen(true));
    expect(aside().hasAttribute("inert")).toBe(false);
    expect(aside().hasAttribute("data-collapsed")).toBe(false);
    expect(isOpen()).toBe(true);
  });

  it("stays shut while Payload still opens the menu by the stored preference", async () => {
    menu.settled = false;
    await show(pagesList);
    await act(async () => setNavOpen(true));

    expect(aside().hasAttribute("inert")).toBe(true);
  });

  it("starts shut on the next page, whatever link led there", async () => {
    menu.open = true;
    await show(pagesList);

    expect(aside().hasAttribute("inert")).toBe(true);
    expect(menu.open).toBe(false);
  });

  it("closes when the focus moves on to the page, but not to the settings popup", async () => {
    await show(pagesList);
    const popup = document.createElement("div");
    popup.dataset.popupId = "settings-menu";
    popup.innerHTML = "<button></button>";
    const field = document.createElement("input");
    document.body.append(popup, field);
    await act(async () => setNavOpen(true));

    await act(async () => popup.querySelector("button")?.focus());
    expect(aside().hasAttribute("inert")).toBe(false);
    await act(async () => field.focus());
    expect(aside().hasAttribute("inert")).toBe(true);
    popup.remove();
    field.remove();
  });

  it("follows the viewport when it crosses 1024 px", async () => {
    const resize = viewport(true);
    await show(pagesList);
    expect(aside().hasAttribute("inert")).toBe(false);

    act(() => resize(false));
    expect(aside().hasAttribute("inert")).toBe(true);
    act(() => resize(true));
    expect(aside().hasAttribute("inert")).toBe(false);
    expect(window.matchMedia).toHaveBeenCalledWith("(min-width: 1024px)");
  });

  it("takes the focus, and gives it back when Escape or its own button closes it", async () => {
    await show(pagesList);
    const opener = document.createElement("button");
    document.body.append(opener);

    for (const close of [
      escape,
      async () => byMouse(rail().getByRole("button", { name: "Close menu" })),
    ]) {
      opener.focus();
      await act(async () => setNavOpen(true));
      expect(aside().contains(document.activeElement)).toBe(true);
      await close();
      expect(aside().hasAttribute("inert")).toBe(true);
      expect(document.activeElement).toBe(opener);
    }
    opener.remove();
  });

  it("closes on following a link", async () => {
    await show(pagesList);
    await act(async () => setNavOpen(true));
    await byMouse(inPanel().getByRole("link", { name: "Posts" }));

    expect(aside().hasAttribute("inert")).toBe(true);
  });
});

describe("pins", () => {
  const press = (name: string) => byMouse(inPanel().getByRole("button", { name }));
  const pinnedOnHome = async () => {
    await byMouse(home());
    return linksShown().filter((href) => [pages, posts, header].some((link) => link.href === href));
  };

  it("pins a link from its area and unpins it", async () => {
    await show(pagesList);
    answer({ pins: ["collection:posts", "collection:pages"] });
    await press("Pin Pages");
    expect(await pinnedOnHome()).toEqual([posts.href, pages.href]);

    answer({ readAt: 3, pins: ["collection:pages"] });
    await press("Unpin Posts");
    expect(await pinnedOnHome()).toEqual([pages.href]);
    expect(sent()).toEqual([
      { intent: "pin", pin: "collection:pages" },
      { intent: "unpin", pin: "collection:posts" },
    ]);
  });

  it("moves the focus to Edit when an unpinned link leaves Home", async () => {
    await show("/admin");
    answer({ pins: [] });
    await press("Unpin Posts");

    await waitFor(() => expect(document.activeElement?.textContent).toBe("Add"));
  });

  it("offers no pin for a queue", async () => {
    await show(pagesList);

    expect(inPanel().queryByRole("button", { name: /pin In review/iu })).toBeNull();
  });

  it("shows a change at once and takes it back, with a message, when it is not saved", async () => {
    let refuse = () => undefined as void;
    request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          refuse = () => resolve(new Response(null, { status: 500 }));
        })
    );
    await show(pagesList);
    await press("Pin Pages");
    expect(inPanel().getByRole("button", { name: "Unpin Pages" })).toBeTruthy();

    await act(async () => refuse());
    expect(inPanel().getByRole("button", { name: "Pin Pages" })).toBeTruthy();
    expect(toastError).toHaveBeenCalledWith("The pinned links could not be saved. Try again.");
  });

  it("edits every link that can be pinned, grouped by area", async () => {
    await show("/admin");
    await press("Edit");
    expect(title()).toBe("Pinned links");
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Done"));

    const choices = () =>
      ["Content", "Settings"].map((name) =>
        within(inPanel().getByRole("region", { name }))
          .getAllByRole("button")
          .map((button) => [button.textContent, button.getAttribute("aria-pressed")])
      );
    expect(choices()).toEqual([
      [
        ["Pages", "false"],
        ["Posts", "true"],
      ],
      [["Header", "false"]],
    ]);
    answer({ pins: ["collection:posts", "collection:header"] });
    await press("Header");
    expect(choices()[1]).toEqual([["Header", "true"]]);

    await press("Done");
    expect(title()).toBe("Home");
    expect(linksShown()).toContain(header.href);
  });

  it("offers to add a pin when there is none", async () => {
    await show("/admin", { personal: { ...PINNED, pins: [] } });

    expect(inPanel().getByRole("button", { name: "Add" })).toBeTruthy();
  });

  it("shows no pins and no recent documents to a viewer who may not have them", async () => {
    await show("/admin", {});

    expect(linksShown()).toEqual(["/admin", review.href]);
    expect(inPanel().queryAllByRole("button")).toEqual([]);
    await byMouse(area(/^Content/u));
    expect(inPanel().queryAllByRole("button")).toEqual([]);
    await show(`${pagesList}/4`, {});
    expect(request).not.toHaveBeenCalled();
  });
});

describe("recent documents", () => {
  it("names each document in full, with its kind, on its one line", async () => {
    await show("/admin");

    const about = inPanel().getByRole("link", { name: "About us · Page" });
    expect(about.getAttribute("title")).toBe("About us · Page");
    expect(about.textContent).toBe("About us");
  });

  it("records an opened document once, however often its page mounts", async () => {
    answer({ recents: [] });
    await show(`${pagesList}/a%20b`);
    await show(`${pagesList}/a%20b/versions`);
    expect(sent()).toEqual([{ intent: "opened", collection: "pages", id: "a b" }]);

    await show("/admin/collections/posts/9");
    expect(sent()).toHaveLength(2);
  });

  it("records nothing off a document of the sidebar's collections", async () => {
    for (const path of [
      "/admin",
      pagesList,
      `${pagesList}/create`,
      `${pagesList}/trash`,
      "/admin/collections/users/1",
      "/admin/globals/header",
    ]) {
      await show(path);
    }

    expect(request).not.toHaveBeenCalled();
  });

  it("records a save shortly after it, a save in a drawer too", async () => {
    vi.useFakeTimers();
    try {
      await show(pagesList);
      documentEvents.mostRecentUpdate = { entitySlug: "posts", id: 9, updatedAt: "2026-12-25" };
      await show(pagesList);
      expect(request).not.toHaveBeenCalled();

      await act(async () => vi.advanceTimersByTimeAsync(1000));
      await show(pagesList);
      await act(async () => vi.advanceTimersByTimeAsync(1000));
      expect(sent()).toEqual([{ intent: "opened", collection: "posts", id: "9" }]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("stays quiet when a document cannot be recorded", async () => {
    request.mockRejectedValueOnce(new Error("offline"));
    await show(`${pagesList}/4`);

    expect(toastError).not.toHaveBeenCalled();
    expect(title()).toBe("Content");
  });
});

describe("scroll across navigation", () => {
  const offsets = new WeakMap<Element, number>();
  const rowHeight = 40;
  const scrollTop = Object.getOwnPropertyDescriptor(Element.prototype, "scrollTop");

  // jsdom has no layout: let scrollTop clamp to the links rendered so far, as a browser does.
  Object.defineProperty(Element.prototype, "scrollTop", {
    configurable: true,
    get() {
      return offsets.get(this) ?? 0;
    },
    set(value: number) {
      const max = this.querySelectorAll(".admin-kit-sidebar__link").length * rowHeight;
      offsets.set(this, Math.min(value, max));
    },
  });

  afterAll(() => {
    if (scrollTop) {
      Object.defineProperty(Element.prototype, "scrollTop", scrollTop);
    }
  });

  const leaveScrolledTo = async (top: number) => {
    await show(pagesList);
    list().scrollTop = top;
    fireEvent.scroll(list());
    expect(list().scrollTop).toBe(top);
  };

  it("comes back at the same scroll with the last links while the next page still reads", async () => {
    await leaveScrolledTo(120);
    await show("/admin/collections/posts", { sidebar: slowReads().sidebar });

    expect(list().scrollTop).toBe(120);
    expect(linksShown()).toContain(review.href);
  });

  it("comes back at the same scroll once a late list arrives, not clamped to the outline", async () => {
    await leaveScrolledTo(120);
    await loadPage();

    const { sidebar, arrive } = slowReads();
    await show("/admin/collections/posts", { sidebar });
    expect(list().scrollTop).toBe(0);
    await arrive();

    expect(list().scrollTop).toBe(120);
  });

  it("starts another area, and a tab that never scrolled, at the top", async () => {
    await leaveScrolledTo(120);
    await byMouse(area(/^Settings/u));
    expect(list().scrollTop).toBe(0);

    sessionStorage.clear();
    await loadPage();
    await show(pagesList);
    expect(list().scrollTop).toBe(0);
  });
});
