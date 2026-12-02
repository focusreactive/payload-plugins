// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
const refresh = vi.fn();
const openDrawer = vi.fn();
const closeDrawer = vi.fn();
const toastSuccess = vi.fn();
const drawer = vi.hoisted(() => ({
  onSave: undefined as undefined | ((args: { doc: { id: number }; operation: string }) => void),
}));
vi.mock("next/navigation.js", () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock("@payloadcms/ui", () => ({
  SearchIcon: () => null,
  PlusIcon: () => null,
  toast: { success: (...args: unknown[]) => toastSuccess(...args) },
  useConfig: () => ({ config: { routes: { admin: "/admin" } } }),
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

const { SearchDialog } = await import("../src/topbar/SearchDialog.js");
const { CreateLauncher } = await import("../src/topbar/CreateLauncher.js");

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(cleanup);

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

  it("the Create menu focuses its first item, moves with arrows, closes on Escape and opens the drawer", () => {
    render(
      createElement(CreateLauncher, {
        variant: "menu",
        collections: [
          { slug: "page", label: "Page" },
          { slug: "articles", label: "Story" },
        ],
      })
    );
    const trigger = screen.getByRole("button", { name: /createButton/u });
    act(() => {
      fireEvent.click(trigger);
    });
    const items = screen.getAllByRole("menuitem");
    expect(document.activeElement).toBe(items[0]);
    act(() => {
      fireEvent.keyDown(items[0] as HTMLElement, { key: "ArrowDown" });
    });
    expect(document.activeElement).toBe(items[1]);
    act(() => {
      fireEvent.keyDown(items[1] as HTMLElement, { key: "Escape" });
    });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
    act(() => {
      fireEvent.click(trigger);
    });
    act(() => {
      fireEvent.click(screen.getAllByRole("menuitem")[1] as HTMLElement);
    });
    expect(openDrawer).toHaveBeenCalled();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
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
