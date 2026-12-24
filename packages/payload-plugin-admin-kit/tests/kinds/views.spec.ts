import { createElement as h, type ReactNode } from "react";
import { prerenderToNodeStream } from "react-dom/static";
import { describe, expect, it, vi } from "vitest";

import { breakdown } from "../../src/dashboard/factories";
import type { ActionsModel, RowsModel, SeriesModel, WidgetState } from "../../src/types";
import { memoryContext } from "../viewer-list-memory";

vi.mock("next/navigation.js", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

vi.mock("@payloadcms/ui", () => ({
  useTranslation: () => ({
    t: (key: string, vars?: Record<string, unknown>) =>
      vars ? `${key}(${Object.values(vars).join(",")})` : key,
    i18n: { language: "en" },
  }),
  useConfig: () => ({ config: { routes: { admin: "/admin" } } }),
  useDocumentDrawer: () => [() => null, () => null, { openDrawer: vi.fn(), closeDrawer: vi.fn() }],
  toast: { success: vi.fn() },
  PlusIcon: () => h("i", { className: "plus" }),
  Link: ({
    href,
    className,
    children,
  }: {
    href: string;
    className?: string;
    children: ReactNode;
  }) => h("a", { href, className }, children),
  Button: ({ children }: { children: ReactNode }) => h("button", { type: "button" }, children),
}));

const { loadBreakdown } = await import("../../src/dashboard/kinds/breakdown");
const { ActionsView, BreakdownView, MetricsView, PhotoView, RowsView, SeriesView } =
  await import("../../src/dashboard/views");

const settled = async (node: ReactNode) => {
  const { prelude } = await prerenderToNodeStream(node);
  let html = "";
  for await (const chunk of prelude) {
    html += String(chunk);
  }
  return html;
};

const rows = (total: number): Promise<WidgetState<RowsModel>> =>
  Promise.resolve({
    state: "ready",
    model: {
      total,
      href: "/admin/collections/leads",
      rows: [{ id: "1", title: "Ada", href: "/admin/collections/leads/1" }],
    },
  });

const rejected = (): Promise<never> => Promise.reject(new Error("database is down"));

describe("RowsView", () => {
  it("names the list link with the widget's link label", async () => {
    const html = await settled(
      h(RowsView, { title: "Latest leads", data: rows(3), linkLabel: "View leads" })
    );
    expect(html).toContain("View leads");
    expect(html).not.toContain("widgetViewAll");
  });

  it("falls back to View all without a link label", async () => {
    const html = await settled(h(RowsView, { title: "Latest leads", data: rows(3) }));
    expect(html).toContain("adminKit:widgetViewAll");
  });

  it("draws the row glyph the spec names", async () => {
    const person = await settled(
      h(RowsView, { title: "Latest leads", data: rows(3), glyph: "person" })
    );
    const document = await settled(h(RowsView, { title: "Latest leads", data: rows(3) }));
    expect(person).toContain("M10 9.5a3 3 0 1 0 0-6");
    expect(document).not.toContain("M10 9.5a3 3 0 1 0 0-6");
  });

  it("puts the queue's waiting count under the title, unless a description is set", async () => {
    const summary = await settled(
      h(RowsView, { title: "New quote requests", data: rows(15), summary: "queueWaiting" })
    );
    expect(summary).toContain("adminKit:queueWaiting(15)");

    const described = await settled(
      h(RowsView, {
        title: "New quote requests",
        description: "Oldest first",
        data: rows(15),
        summary: "queueWaiting",
      })
    );
    expect(described).toContain("Oldest first");
    expect(described).not.toContain("queueWaiting");
  });
});

describe("a scheduled row", () => {
  it("leaves the time to the browser, which knows the viewer's time zone", async () => {
    const date = "2026-12-24T21:00:00.000Z";
    const data: Promise<WidgetState<RowsModel>> = Promise.resolve({
      state: "ready",
      model: { rows: [{ id: "1", title: "Sale", href: "/1", aside: { kind: "dateTime", date } }] },
    });
    const html = await settled(h(RowsView, { title: "Upcoming", data }));
    expect(html).toContain(`dateTime="${date}">\u00A0</time>`);
  });

  it("says when the list stopped early, over the widget's own empty text", async () => {
    const data: Promise<WidgetState<RowsModel>> = Promise.resolve({
      state: "empty",
      message: "Not everything was checked.",
    });
    const html = await settled(
      h(RowsView, { title: "Upcoming", data, emptyText: "Nothing scheduled" })
    );
    expect(html).toContain("Not everything was checked.");
    expect(html).not.toContain("Nothing scheduled");
  });
});

describe("SeriesView", () => {
  it("links the card to its windowed list", async () => {
    const href = "/admin/collections/pages?preset=&where[and][0][createdAt][greater_than_equal]=x";
    const data: Promise<WidgetState<SeriesModel>> = Promise.resolve({
      state: "ready",
      model: { bucket: "day", points: [], total: 0, href },
    });
    const html = await settled(
      h(SeriesView, { title: "Pages over time", data, compare: false, until: "2026-12-02" })
    );
    expect(html).toContain(`href="${href.replaceAll("&", "&amp;")}"`);
    expect(html).toContain("adminKit:widgetViewAll");

    const named = await settled(
      h(SeriesView, {
        title: "Pages over time",
        data,
        compare: false,
        until: "2026-12-02",
        linkLabel: "All pages",
      })
    );
    expect(named).toContain("All pages");
    expect(named).not.toContain("widgetViewAll");
  });
});

describe("BreakdownView", () => {
  it("shows Other after the top groups in both forms, without a link", async () => {
    const countries = ["DE", "ES", "FR", "IT", "PL", "PT"];
    const ctx = memoryContext({
      collections: { quotes: {} },
      rows: { quotes: countries.map((country, id) => ({ id, country })) },
    });
    const markets = breakdown({
      label: "Requests by country",
      collection: "quotes",
      groupBy: "country",
      top: 5,
      rest: true,
    });

    for (const form of ["segmented", "bars"] as const) {
      const html = await settled(
        h(BreakdownView, { title: "Requests by country", data: loadBreakdown(ctx, markets), form })
      );
      const items = html.match(/<li>.*?<\/li>/gu) ?? [];
      expect(items, form).toHaveLength(6);
      expect(
        items.filter((item) => item.includes("<a ")),
        form
      ).toHaveLength(5);
      expect(items.at(-1), form).toContain("adminKit:aggregateOther");
      expect(items.at(-1), form).not.toContain("<a ");
    }
  });
});

describe("a kit widget whose read rejects", () => {
  it("shows the error frame, not a loading frame left for the client", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const framed = await settled(h(RowsView, { title: "Latest leads", data: rejected() }));
    const band = await settled(
      h(MetricsView, { title: "Totals", data: rejected(), tiles: [], days: 30 })
    );
    const photo = await settled(
      h(PhotoView, { title: "Latest image", data: rejected(), editLabel: "Edit" })
    );
    spy.mockRestore();

    for (const html of [framed, band, photo]) {
      expect(html).toContain('data-state="error"');
      expect(html).not.toContain('aria-busy="true"');
      expect(html).not.toContain("database is down");
    }
  });
});

describe("ActionsView", () => {
  const actions: Promise<WidgetState<ActionsModel>> = Promise.resolve({
    state: "ready",
    model: {
      items: [
        { slug: "page", label: "Page" },
        { slug: "media", label: "Media" },
      ],
    },
  });

  it("shows a collection's own icon on its tile and the plus elsewhere", async () => {
    const html = await settled(
      h(ActionsView, {
        title: "Quick create",
        data: actions,
        icons: { page: h("b", { className: "page-icon" }) },
      })
    );
    expect(html.match(/page-icon/gu)).toHaveLength(1);
    expect(html.match(/class="plus"/gu)).toHaveLength(1);
  });
});
