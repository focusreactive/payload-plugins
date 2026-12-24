// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { createElement as h, lazy, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { WidgetState } from "../src/types";

vi.mock("next/navigation.js", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@payloadcms/ui", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
  Link: ({ children }: { children: ReactNode }) => h("a", null, children),
  Button: ({ children }: { children: ReactNode }) => h("button", { type: "button" }, children),
}));

const { WidgetBody } = await import("../src/ui/frame/WidgetBody");
const { WidgetBoundary } = await import("../src/ui/frame/WidgetBoundary");

const stateIn = (container: HTMLElement) =>
  container.querySelector("[data-state]")?.getAttribute("data-state");

const mount = async (node: ReactNode) => {
  const view = await act(async () => render(node));
  return { ...view, update: (next: ReactNode) => act(async () => view.rerender(next)) };
};

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("WidgetBoundary", () => {
  const widget = (component: () => Promise<{ default: () => ReactNode }>) =>
    h(WidgetBoundary, { frame: { title: "Shipping" }, children: h(lazy(component)) });
  const working = async () => ({ default: () => h("p", null, "12 parcels") });
  const failing = () => Promise.reject(new Error("carrier API is down"));
  const hanging = () => new Promise<never>(() => undefined);

  it("keeps a widget that throws, or never answers, inside its own frame", async () => {
    const failed = await mount(widget(failing));
    expect(stateIn(failed.container)).toBe("error");
    expect(failed.container.textContent).toContain("Shipping");
    expect(failed.container.textContent).not.toContain("carrier");

    expect(stateIn((await mount(widget(hanging))).container)).toBe("loading");
  });

  it("shows the widget again once a refresh brings a working one", async () => {
    const { container, update } = await mount(widget(failing));
    await update(widget(working));

    expect(container.textContent).toBe("12 parcels");
  });
});

describe("WidgetBody", () => {
  const body = (data: Promise<WidgetState<{ rows?: string[] }>>) =>
    h(WidgetBody<{ rows?: string[] }>, {
      title: "Rows",
      data,
      render: (model) => (model.rows as string[]).join(", "),
    });

  it("recovers from a model it could not render when fresh data arrives", async () => {
    const { container, update } = await mount(body(Promise.resolve({ state: "ready", model: {} })));
    expect(stateIn(container)).toBe("error");

    await update(body(Promise.resolve({ state: "ready", model: { rows: ["a", "b"] } })));
    expect(stateIn(container)).toBe("ready");
    expect(container.textContent).toContain("a, b");
  });
});
