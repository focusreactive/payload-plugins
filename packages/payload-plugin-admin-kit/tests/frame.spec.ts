import { createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { prerenderToNodeStream } from "react-dom/static";
import { describe, expect, it, vi } from "vitest";

import type { WidgetState } from "../src/types.js";

const refresh = vi.fn();

vi.mock("next/navigation.js", () => ({ useRouter: () => ({ refresh }) }));

vi.mock("@payloadcms/ui", () => ({
  useTranslation: () => ({
    t: (key: string, vars?: Record<string, unknown>) =>
      vars ? `${key}(${Object.values(vars).join(",")})` : key,
    i18n: { language: "en" },
  }),
  Link: ({
    href,
    className,
    children,
  }: {
    href: string;
    className?: string;
    children: ReactNode;
  }) => h("a", { href, className }, children),
  Button: ({ onClick, children }: { onClick?: () => void; children: ReactNode }) =>
    h("button", { type: "button", onClick }, children),
}));

const { WidgetFrame } = await import("../src/ui/frame/WidgetFrame.js");
const { WidgetBody } = await import("../src/ui/frame/WidgetBody.js");

// Each case passes only the props its frame state needs.
const frame = (props: Record<string, unknown>) =>
  renderToStaticMarkup(h(WidgetFrame, { title: "Quote requests", ...props } as never));

const settled = async (node: ReactNode) => {
  const { prelude } = await prerenderToNodeStream(node);
  let html = "";
  for await (const chunk of prelude) {
    html += String(chunk);
  }
  return html;
};

const body = (data: Promise<WidgetState<{ value: number }>>) =>
  settled(
    h(WidgetBody<{ value: number }>, {
      title: "Quote requests",
      action: { href: "/admin/collections/quotes", label: "View all" },
      data,
      render: (model) => h("strong", { className: "figure" }, model.value),
    })
  );

describe("WidgetFrame", () => {
  it("renders the title, description, action and content when ready", () => {
    const html = frame({
      description: "Daily counts",
      action: { href: "/admin/collections/quotes", label: "View all" },
      children: h("p", null, "42"),
    });
    expect(html).toContain('data-state="ready"');
    expect(html).toContain("<h2");
    expect(html).toContain("Quote requests");
    expect(html).toContain("Daily counts");
    expect(html).toContain('href="/admin/collections/quotes"');
    expect(html).toContain("<p>42</p>");
  });

  it("reserves the widget's shape while loading", () => {
    const html = frame({ state: "loading", skeleton: "chart", children: h("p", null, "42") });
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("admin-kit-frame__skeleton--chart");
    expect(html).not.toContain("42");
  });

  it("says what fills an empty widget, with its action", () => {
    const html = frame({
      state: "empty",
      emptyText: "Quote requests will appear here as they come in.",
      emptyAction: { href: "/admin/collections/quotes/create", label: "New request" },
    });
    expect(html).toContain("Quote requests will appear here as they come in.");
    expect(html).toContain('href="/admin/collections/quotes/create"');
    expect(frame({ state: "empty" })).toContain("adminKit:frameEmpty");
  });

  it("names the collection the viewer cannot open and shows no destination", () => {
    const html = frame({
      state: "no-access",
      noAccess: "Quote requests",
      action: { href: "/admin/collections/quotes", label: "View all" },
      children: h("p", null, "secret"),
    });
    expect(html).toContain("adminKit:frameNoAccess(Quote requests)");
    expect(html).not.toContain("secret");
    expect(html).not.toContain("View all");
  });

  it("offers a retry and the list link on error", () => {
    const html = frame({
      state: "error",
      error: { message: "Too many records to chart here", href: "/admin/collections/quotes" },
    });
    expect(html).toContain("Too many records to chart here");
    expect(html).toContain("adminKit:frameRetry");
    expect(html).toContain("adminKit:frameOpenList");
    expect(html).toContain('href="/admin/collections/quotes"');
    expect(frame({ state: "error" })).toContain("adminKit:frameError");
  });

  it("marks the feature tone for the dark chart card", () => {
    expect(frame({ tone: "feature" })).toContain('data-tone="feature"');
  });
});

describe("WidgetBody", () => {
  it("renders the model once the loader resolves", async () => {
    const html = await body(Promise.resolve({ state: "ready", model: { value: 7 } }));
    expect(html).toContain('data-state="ready"');
    expect(html).toContain('<strong class="figure">7</strong>');
  });

  it("passes the loader's empty, no-access and error states to the frame", async () => {
    expect(await body(Promise.resolve({ state: "empty" }))).toContain('data-state="empty"');
    const denied = await body(Promise.resolve({ state: "no-access", label: "Quote requests" }));
    expect(denied).toContain("adminKit:frameNoAccess(Quote requests)");
    const failed = await body(Promise.resolve({ state: "error", message: "Too many" }));
    expect(failed).toContain('data-state="error"');
    expect(failed).toContain("Too many");
  });

  it("adds the model's frame props, or hands the whole widget to a shell", async () => {
    const ready = Promise.resolve<WidgetState<{ value: number }>>({
      state: "ready",
      model: { value: 7 },
    });
    const decorated = await settled(
      h(WidgetBody<{ value: number }>, {
        title: "Quote requests",
        data: ready,
        decorate: (model) => ({ description: `${model.value} waiting` }),
        render: (model) => h("strong", null, model.value),
      })
    );
    expect(decorated).toContain("7 waiting");
    expect(decorated).toContain("<strong>7</strong>");

    const shelled = await settled(
      h(WidgetBody<{ value: number }>, {
        title: "Quote requests",
        data: ready,
        shell: (model) => h("aside", { className: "band" }, model.value),
        render: () => null,
      })
    );
    expect(shelled).toContain('<aside class="band">7</aside>');
    expect(shelled).not.toContain("admin-kit-frame");
  });

  it("shows the given fallback while the loader is pending", () => {
    const html = renderToStaticMarkup(
      h(WidgetBody<{ value: number }>, {
        title: "Quote requests",
        data: new Promise<never>(() => undefined),
        fallback: h("p", { className: "band-skeleton" }),
        render: () => null,
      })
    );
    expect(html).toContain('<p class="band-skeleton"></p>');
    expect(html).not.toContain("admin-kit-frame");
  });

  it("shows the error frame when a loader rejects anyway", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const html = await body(Promise.reject(new Error("boom")));
    spy.mockRestore();
    expect(html).toContain('data-state="error"');
    expect(html).not.toContain("boom");
  });
});
