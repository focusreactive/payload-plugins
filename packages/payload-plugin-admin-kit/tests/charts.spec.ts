import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { SeriesPoint } from "../src/types";

vi.mock("@payloadcms/ui", () => ({
  useTranslation: () => ({
    t: (key: string, vars?: Record<string, unknown>) =>
      vars ? `${key}(${Object.values(vars).join(",")})` : key,
    i18n: { language: "en" },
  }),
  Link: ({ href, className, children }: { href: string; className?: string; children: unknown }) =>
    h("a", { href, className }, children as never),
}));

const { LineChart } = await import("../src/ui/charts/LineChart");
const { Columns } = await import("../src/ui/charts/Columns");
const { Sparkline } = await import("../src/ui/charts/Sparkline");
const { SegmentedBar } = await import("../src/ui/charts/SegmentedBar");
const { RankedBars } = await import("../src/ui/charts/RankedBars");
const { Heatmap } = await import("../src/ui/charts/Heatmap");
const { nextIndex } = await import("../src/ui/charts/ChartInspector");
const { axisMarks, niceScale } = await import("../src/ui/charts/scale");

// One renderer for every chart, each with its own props type.
const render = (component: unknown, props: Record<string, unknown>) =>
  renderToStaticMarkup(h(component as never, props as never));

const points: SeriesPoint[] = [
  { start: "2026-11-30", current: 2, previous: 1 },
  { start: "2026-12-01", current: 5, previous: 3 },
  { start: "2026-12-02", current: 0, previous: 4 },
];

const table = (html: string) => html.match(/<table[\s\S]*<\/table>/u)?.[0] ?? "";

describe("niceScale", () => {
  it("rounds the top to four even steps of at least one", () => {
    expect(niceScale(0)).toEqual({ top: 4, ticks: [0, 1, 2, 3, 4] });
    expect(niceScale(5)).toEqual({ top: 8, ticks: [0, 2, 4, 6, 8] });
    expect(niceScale(17)).toEqual({ top: 20, ticks: [0, 5, 10, 15, 20] });
  });
});

describe("axisMarks", () => {
  it("steps evenly back from the last point, with at most five marks", () => {
    expect(axisMarks(7)).toEqual([0, 2, 4, 6]);
    expect(axisMarks(13)).toEqual([0, 3, 6, 9, 12]);
    expect(axisMarks(30)).toEqual([5, 13, 21, 29]);
    expect([0, 1, 2].map(axisMarks)).toEqual([[], [0], [0, 1]]);

    for (let count = 2; count <= 400; count += 1) {
      const marks = axisMarks(count);
      const steps = new Set(marks.slice(1).map((mark, index) => mark - (marks[index] ?? 0)));
      expect([steps.size, marks.at(-1), marks.length <= 5], String(count)).toEqual([
        1,
        count - 1,
        true,
      ]);
    }
  });
});

describe("nextIndex", () => {
  it("moves with arrows, jumps with Home and End, and stays in bounds", () => {
    expect(nextIndex("ArrowRight", 0, 3)).toBe(1);
    expect(nextIndex("ArrowRight", 2, 3)).toBe(2);
    expect(nextIndex("ArrowLeft", 0, 3)).toBe(0);
    expect(nextIndex("Home", 2, 3)).toBe(0);
    expect(nextIndex("End", 0, 3)).toBe(2);
    expect(nextIndex("Enter", 1, 3)).toBeUndefined();
  });
});

describe("LineChart", () => {
  const html = render(LineChart, { title: "Requests over time", points, bucket: "day" });

  it("draws the current line with its area and the previous period dashed", () => {
    expect(html).toContain("admin-kit-line__current");
    expect(html).toContain("admin-kit-line__area");
    expect(html).toContain("admin-kit-line__previous");
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/u);
  });

  it("gives every point an inspector target with its exact counts and dates", () => {
    expect(html.match(/admin-kit-inspector__hit/gu)).toHaveLength(3);
    expect(html).toContain("Dec 1");
    expect(html).toContain("adminKit:chartCurrent");
    expect(html).toContain("adminKit:chartPrevious");
  });

  it("puts a screen-reader table of dates, current and previous values under the chart", () => {
    const rows = table(html);
    expect(rows).toContain("<caption>Requests over time</caption>");
    expect(rows).toContain("Nov 30");
    expect(rows).toMatch(/<td>5<\/td><td>3<\/td>/u);
  });

  it("labels week bins with their date span", () => {
    const weekly = render(LineChart, {
      title: "Requests",
      points: [{ start: "2026-11-27", current: 3 }],
      bucket: "week",
    });
    expect(weekly).toContain("Nov 27 – Dec 3");
  });

  it("renders the empty note when both periods are zero", () => {
    const empty = render(LineChart, {
      title: "Requests",
      points: [{ start: "2026-12-01", current: 0, previous: 0 }],
      bucket: "day",
    });
    expect(empty).toContain("adminKit:chartEmpty");
    expect(empty).not.toContain("<svg");
  });
});

describe("Columns", () => {
  it("stacks each series in its breakdown colour with a legend and a table", () => {
    const html = render(Columns, {
      title: "Demand by product category",
      bucket: "day",
      points: [
        { start: "2026-12-01", current: 3, values: { grinders: 1, espresso: 2 } },
        { start: "2026-12-02", current: 2, values: { espresso: 2 } },
      ],
      series: [
        { key: "espresso", label: "Espresso machines" },
        { key: "grinders", label: "Grinders" },
      ],
    });
    expect(html.match(/<rect/gu)).toHaveLength(3);
    expect(html).toContain("var(--ak-breakdown-1)");
    expect(html).toContain("var(--ak-breakdown-2)");
    expect(html).toContain("Espresso machines");
    expect(table(html)).toContain("Grinders");
    expect(html.match(/admin-kit-inspector__hit/gu)).toHaveLength(2);
  });

  it("draws one column per point without series", () => {
    const html = render(Columns, { title: "Requests", bucket: "day", points });
    expect(html.match(/<rect/gu)).toHaveLength(2);
    expect(table(html)).toContain("<caption>Requests</caption>");
  });
});

describe("Sparkline", () => {
  it("draws a decorative line and nothing for fewer than two values", () => {
    expect(render(Sparkline, { values: [1, 4, 2] })).toMatch(/<svg[^>]*aria-hidden="true"/u);
    expect(render(Sparkline, { values: [1] })).toBe("");
  });
});

describe("SegmentedBar", () => {
  const html = render(SegmentedBar, {
    title: "Quote pipeline",
    model: {
      total: 10,
      groups: [
        { key: "new", label: "New", value: 6, href: "/admin/collections/quotes?status=new" },
        { key: "quoted", label: "Quoted", value: 0 },
      ],
      other: 4,
    },
  });

  it("shows each group as a coloured segment with its label, count and share", () => {
    expect(html).toContain("New");
    expect(html).toContain("60%");
    expect(html).toContain("adminKit:aggregateOther");
    expect(html).toContain("40%");
    expect(html).toContain('href="/admin/collections/quotes?status=new"');
    expect(html.match(/admin-kit-segments__segment"/gu)).toHaveLength(2);
  });

  it("lists the groups as text under the chart's name, and an empty note without data", () => {
    expect(html).toMatch(/<ul aria-label="Quote pipeline"/u);
    expect(html).toMatch(/<div aria-hidden="true" class="admin-kit-segments__bar">/u);
    expect(render(SegmentedBar, { title: "x", model: { total: 0, groups: [] } })).toContain(
      "adminKit:chartEmpty"
    );
  });
});

describe("RankedBars", () => {
  it("ranks rows with bars relative to the first, thumbnails and links", () => {
    const html = render(RankedBars, {
      title: "Most requested products",
      thumbnails: true,
      model: {
        rows: [
          {
            key: "a",
            label: "Linea Mini",
            value: 8,
            image: { src: "/a.jpg", alt: "" },
            href: "/a",
          },
          { key: "b", label: "GS3", value: 2 },
        ],
      },
    });
    expect(html).toContain('src="/a.jpg"');
    expect(html).toContain("admin-kit-ranked__glyph");
    expect(html).toContain("width:25%");
    expect(html).toContain('href="/a"');
    expect(html).toMatch(/<ol aria-label="Most requested products"/u);
    expect(html).toContain("Linea Mini");
    expect(html).toContain(">8</span>");
  });
});

describe("Heatmap", () => {
  it("renders an accessible table with levels relative to the busiest cell", () => {
    const html = render(Heatmap, {
      title: "When requests arrive",
      model: {
        rows: ["Mon", "Tue"],
        columns: ["00–08", "08–11"],
        cells: [
          [0, 4],
          [1, 2],
        ],
        max: 4,
      },
    });
    expect(html).toMatch(/<caption[^>]*>When requests arrive<\/caption>/u);
    expect(html).toContain('<th scope="row">Mon</th>');
    expect(html).toContain('data-level="4"');
    expect(html).toContain('data-level="1"');
    expect(html).toContain('data-level="0"');
  });
});
