// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
const refresh = vi.fn();
const openDrawer = vi.fn();
const closeDrawer = vi.fn();
const toastSuccess = vi.fn();
const viewer = vi.hoisted(() => ({ locale: undefined as string | undefined }));
const drawer = vi.hoisted(() => ({
  onSave: undefined as undefined | ((args: { doc: { id: number }; operation: string }) => void),
}));
vi.mock("next/navigation.js", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("@payloadcms/ui", () => ({
  SearchIcon: () => null,
  PlusIcon: () => null,
  toast: { success: (...args: unknown[]) => toastSuccess(...args) },
  useConfig: () => ({ config: { routes: { admin: "/admin" } } }),
  useLocale: () => ({ code: viewer.locale }),
  useDocumentDrawer: () => [
    (props: { onSave: typeof drawer.onSave }) => {
      drawer.onSave = props.onSave;
      return null;
    },
    () => null,
    { openDrawer, closeDrawer },
  ],
  useTranslation: () => ({
    t: (key: string, values?: Record<string, string>) =>
      values?.label ? `${key}:${values.label}` : key,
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
// Radix's popper measures its anchor with ResizeObserver, which jsdom lacks.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const { SearchDialog } = await import("../src/topbar/SearchDialog");
const { CreateLauncher } = await import("../src/create/CreateLauncher");

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(cleanup);

const focusedText = () => document.activeElement?.textContent;

describe("top bar client", () => {
  it("SearchDialog opens on ⌘K, lists local then remote groups, highlights, moves with arrows and opens with Enter", async () => {
    vi.useFakeTimers();
    globalThis.fetch = vi.fn(async () =>
      Response.json({
        groups: [
          {
            group: "quoteRequests",
            label: "Quote requests",
            items: [
              {
                id: "7",
                title: "Marble House",
                subtitle: "Meridian 2",
                href: "/admin/collections/quoteRequests/7",
              },
            ],
          },
        ],
      })
    ) as never;
    render(
      createElement(SearchDialog, {
        endpoint: "/api/admin-kit/search",
        goTo: [
          { href: "/admin", label: "Dashboard" },
          { href: "/admin/collections/page", label: "Pages" },
        ],
        create: [{ href: "/admin/collections/page/create", label: "Page" }],
      })
    );
    act(() => {
      fireEvent.keyDown(document, { key: "k", metaKey: true });
    });
    const input = screen.getByRole("combobox");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Dashboard",
      "Pages",
      "adminKit:createItem:Page",
    ]);
    act(() => {
      fireEvent.change(input, { target: { value: "ma" } });
    });
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/admin-kit/search?q=ma",
      expect.objectContaining({ credentials: "include" })
    );
    const opts = screen.getAllByRole("option");
    expect(opts.map((o) => o.textContent)).toEqual(["Marble HouseMeridian 2"]);
    expect(opts[0]?.querySelector("mark")?.textContent).toBe("Ma");
    act(() => {
      fireEvent.change(input, { target: { value: "pa" } });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(250);
    });
    const selected = screen.getAllByRole("option").map((o) => o.getAttribute("aria-selected"));
    expect(selected[0]).toBe("true");
    act(() => {
      fireEvent.keyDown(input, { key: "ArrowDown" });
    });
    expect(input.getAttribute("aria-activedescendant")).toContain("option-1");
    act(() => {
      fireEvent.keyDown(input, { key: "Enter" });
    });
    expect(push).toHaveBeenCalled();
    expect(screen.queryByRole("combobox")).toBeNull();
    vi.useRealTimers();
  });

  describe("SearchDialog while the next results load", () => {
    const answer = (name: string) =>
      Response.json({
        groups: [
          { group: "pages", label: "Pages", items: [{ id: name, title: name, href: `/${name}` }] },
        ],
      });
    const dialog = () =>
      createElement(SearchDialog, {
        endpoint: "/api/admin-kit/search",
        goTo: [{ href: "/admin/collections/quotes", label: "Quotes" }],
        create: [],
      });
    const type = async (value: string, wait = 250) => {
      act(() => {
        fireEvent.change(screen.getByRole("combobox"), { target: { value } });
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(wait);
      });
    };
    const option = (name: string) =>
      screen.getAllByRole("option").find(({ textContent }) => textContent === name) as HTMLElement;

    beforeEach(() => {
      vi.useFakeTimers();
      globalThis.fetch = vi.fn(async (url: string) =>
        answer(new URL(url, "http://localhost").searchParams.get("q") ?? "")
      ) as never;
    });

    afterEach(() => {
      viewer.locale = undefined;
      vi.useRealTimers();
    });

    it("keeps the last query's results in sight, but opens none of them", async () => {
      render(dialog());
      act(() => {
        fireEvent.click(screen.getByRole("button"));
      });
      await type("quo");
      expect(option("quo").getAttribute("aria-disabled")).toBe("false");

      await type("quote", 0);
      const input = screen.getByRole("combobox");
      expect(option("quo").getAttribute("aria-disabled")).toBe("true");
      act(() => {
        fireEvent.click(option("quo"));
      });
      expect(push).not.toHaveBeenCalled();

      act(() => {
        fireEvent.keyDown(input, { key: "ArrowDown" });
      });
      expect(option("Quotes").getAttribute("aria-selected")).toBe("true");

      await type("quote x", 0);
      act(() => {
        fireEvent.keyDown(input, { key: "Enter" });
      });
      expect(push).not.toHaveBeenCalled();

      await type("quote xy");
      act(() => {
        fireEvent.keyDown(input, { key: "Enter" });
      });
      expect(push).toHaveBeenCalledExactlyOnceWith("/quote xy");
    });

    it("asks for the admin's locale, and drops to outdated when it changes", async () => {
      viewer.locale = "de";
      const { rerender } = render(dialog());
      act(() => {
        fireEvent.click(screen.getByRole("button"));
      });
      await type("karte");
      expect(globalThis.fetch).toHaveBeenLastCalledWith(
        "/api/admin-kit/search?q=karte&locale=de",
        expect.anything()
      );

      viewer.locale = "en";
      rerender(dialog());
      expect(option("karte").getAttribute("aria-disabled")).toBe("true");
    });
  });

  it("SearchDialog closes on Escape from the input and returns focus to the trigger", () => {
    render(
      createElement(SearchDialog, { endpoint: "/api/admin-kit/search", goTo: [], create: [] })
    );
    const trigger = screen.getByRole("button");
    act(() => {
      fireEvent.click(trigger);
    });
    const input = screen.getByRole("combobox");

    act(() => {
      fireEvent.keyDown(input, { key: "Escape" });
    });

    expect(screen.queryByRole("combobox")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  describe("SearchDialog focus return after ⌘K", () => {
    const openFrom = (field: HTMLElement) => {
      field.focus();
      act(() => {
        fireEvent.keyDown(document, { key: "k", metaKey: true });
      });
      screen.getByRole("combobox").focus();
    };
    const escape = () => {
      act(() => {
        fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
      });
    };

    it("returns focus to the element that had it", () => {
      render(
        createElement(
          "div",
          null,
          createElement("input", { "aria-label": "Title" }),
          createElement(SearchDialog, { endpoint: "/api/admin-kit/search", goTo: [], create: [] })
        )
      );
      const field = screen.getByRole("textbox", { name: "Title" });
      openFrom(field);

      escape();

      expect(document.activeElement).toBe(field);
    });

    it("falls back to the trigger when that element is gone", () => {
      const field = document.createElement("input");
      document.body.append(field);
      render(
        createElement(SearchDialog, { endpoint: "/api/admin-kit/search", goTo: [], create: [] })
      );
      openFrom(field);
      field.remove();

      escape();

      expect(document.activeElement).toBe(screen.getByRole("button", { name: /searchButton/u }));
    });
  });

  describe("the Create menu", () => {
    const renderMenu = () => {
      render(
        createElement(CreateLauncher, {
          variant: "menu",
          collections: [
            { slug: "page", label: "Page" },
            { slug: "articles", label: "Story" },
            { slug: "media", label: "Media" },
          ],
        })
      );
      const trigger = screen.getByRole("button", { name: /createButton/u });
      trigger.focus();
      return trigger;
    };
    const press = async (key: string) => {
      await act(async () => {
        fireEvent.keyDown(document.activeElement as HTMLElement, { key });
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    };

    it("opens on ArrowDown on the trigger, with focus on the first item", async () => {
      const trigger = renderMenu();

      await press("ArrowDown");

      expect(trigger.getAttribute("aria-expanded")).toBe("true");
      expect(focusedText()).toBe("adminKit:createItem:Page");
    });

    it("moves with the arrows, and Home and End go to the first and last item", async () => {
      renderMenu();
      await press("ArrowDown");

      await press("ArrowDown");
      expect(focusedText()).toBe("adminKit:createItem:Story");
      await press("End");
      expect(focusedText()).toBe("adminKit:createItem:Media");
      await press("Home");
      expect(focusedText()).toBe("adminKit:createItem:Page");
    });

    it("closes on Escape and on Tab, returning focus to the trigger", async () => {
      const trigger = renderMenu();

      for (const key of ["Escape", "Tab"]) {
        await press("Enter");
        expect(trigger.getAttribute("aria-expanded")).toBe("true");

        await press(key);
        expect(trigger.getAttribute("aria-expanded")).toBe("false");
        expect(screen.queryAllByRole("menuitem")).toHaveLength(0);
        await waitFor(() => expect(document.activeElement).toBe(trigger));
      }
    });

    it("opens the item's drawer and closes the menu on Enter", async () => {
      const trigger = renderMenu();
      await press("ArrowDown");
      await press("ArrowDown");

      await press("Enter");

      expect(openDrawer).toHaveBeenCalledTimes(1);
      expect(trigger.getAttribute("aria-expanded")).toBe("false");
    });
  });

  it("after a create save keeps the drawer on the new document and leaves the toast to Payload", () => {
    render(
      createElement(CreateLauncher, {
        variant: "tiles",
        collections: [{ slug: "page", label: "Page" }],
      })
    );

    act(() => {
      drawer.onSave?.({ doc: { id: 12 }, operation: "create" });
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(closeDrawer).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();

    act(() => {
      drawer.onSave?.({ doc: { id: 12 }, operation: "update" });
    });
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
