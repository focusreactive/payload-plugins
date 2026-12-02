// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const nav = { hydrated: true, navOpen: false, navRef: { current: null }, shouldAnimate: true };

vi.mock("@payloadcms/ui", () => ({ useNav: () => nav }));

const { ShellNav } = await import("../src/sidebar/ShellNav.js");

const viewport = (wide: boolean) => {
  const listeners = new Set<() => void>();
  const query = {
    matches: wide,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  window.matchMedia = vi.fn(() => query) as unknown as typeof window.matchMedia;
  return {
    resize: (next: boolean) => {
      query.matches = next;
      for (const listener of listeners) {
        listener();
      }
    },
  };
};

const shell = () => createElement(ShellNav, null, createElement("a", { href: "/admin" }, "Home"));

const aside = (container: HTMLElement) => container.querySelector("aside") as HTMLElement;

afterEach(() => {
  cleanup();
  nav.navOpen = false;
});

describe("ShellNav", () => {
  it("renders without inert on the server, whatever Payload's navOpen says", () => {
    const html = renderToString(shell());

    expect(html).not.toContain("inert");
    expect(html).toContain('class="nav admin-kit-shell-nav');
    expect(html).toContain('class="nav__scroll"');
  });

  it("is never inert and always open on a wide viewport, even when Payload closed the nav", () => {
    viewport(true);

    const { container } = render(shell());

    expect(aside(container).hasAttribute("inert")).toBe(false);
    expect(aside(container).className.split(" ")).toEqual(
      expect.arrayContaining(["nav", "nav--nav-open", "nav--nav-hydrated", "nav--nav-animate"])
    );
  });

  it("is inert and closed under 1024 px while the nav is closed, and clickable once opened", () => {
    viewport(false);

    const closed = render(shell());
    expect(aside(closed.container).hasAttribute("inert")).toBe(true);
    expect(aside(closed.container).classList.contains("nav--nav-open")).toBe(false);
    closed.unmount();

    nav.navOpen = true;
    const open = render(shell());
    expect(aside(open.container).hasAttribute("inert")).toBe(false);
    expect(aside(open.container).classList.contains("nav--nav-open")).toBe(true);
  });

  it("follows the viewport when it crosses 1024 px", () => {
    const screen = viewport(true);
    const { container } = render(shell());
    expect(aside(container).hasAttribute("inert")).toBe(false);

    act(() => screen.resize(false));
    expect(aside(container).hasAttribute("inert")).toBe(true);

    act(() => screen.resize(true));
    expect(aside(container).hasAttribute("inert")).toBe(false);
    expect(window.matchMedia).toHaveBeenCalledWith("(min-width: 1024px)");
  });

  it("hands Payload's navRef to the scroll container", () => {
    viewport(true);

    const { container } = render(shell());

    expect(nav.navRef.current).toBe(container.querySelector(".nav__scroll"));
  });
});
