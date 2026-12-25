import type { DashboardOptions, GridSpan, LayoutItem, WidgetSpec } from "../types";

const DEFAULT_COLUMNS = 4;
const TABLET_COLUMNS = 2;

const WIDE_KINDS = new Set<WidgetSpec["kind"]>([
  "timeSeries",
  "heatmap",
  "photoCard",
  "recordList",
  "queue",
  "recent",
  "scheduled",
  "stale",
]);

export const columnsOf = ({ columns = DEFAULT_COLUMNS }: DashboardOptions) => columns;

const kindSpan = (kind: WidgetSpec["kind"], columns: number): GridSpan => {
  if (kind === "metrics") {
    return "full";
  }
  return Math.ceil(columns / (WIDE_KINDS.has(kind) ? 2 : 4));
};

export const itemSpan = (dashboard: DashboardOptions, item: LayoutItem): number => {
  const columns = columnsOf(dashboard);
  const spec = "widget" in item ? dashboard.widgets[item.widget] : undefined;
  const span = item.span ?? spec?.span ?? (spec ? kindSpan(spec.kind, columns) : "full");
  return span === "full" ? columns : span;
};

const widenToFill = (row: number[], columns: number): number[] => {
  const spans = [...row];
  for (let free = columns - row.reduce((sum, span) => sum + span, 0); free > 0; free -= 1) {
    const narrowest = spans.lastIndexOf(Math.min(...spans));
    spans[narrowest] = (spans[narrowest] ?? 0) + 1;
  }
  return spans;
};

export const fillRows = (spans: number[], columns: number): number[] => {
  const rows: number[][] = [];
  let free = 0;
  for (const span of spans) {
    if (span > free) {
      rows.push([]);
      free = columns;
    }
    rows.at(-1)?.push(span);
    free -= span;
  }
  return rows.flatMap((row) => widenToFill(row, columns));
};

const gridRules = (spans: number[], columns: number): string =>
  [
    `.modular-dashboard{--admin-kit-columns:${columns}}`,
    ...fillRows(spans, columns).map(
      (span, index) =>
        `.modular-dashboard>.widget:nth-child(${index + 1}){--admin-kit-span:${span}}`
    ),
  ].join("");

export const gridCss = (spans: number[], columns: number): string => {
  const tablet = Math.min(columns, TABLET_COLUMNS);
  const tabletSpans = spans.map((span) => (span > columns / 2 ? tablet : 1));
  return `${gridRules(tabletSpans, tablet)}@media (min-width:1101px){${gridRules(spans, columns)}}`;
};

export const assertGrid = (dashboard: DashboardOptions) => {
  const columns = columnsOf(dashboard);
  if (!(Number.isInteger(columns) && columns >= 1)) {
    throw new Error(
      `admin-kit: dashboard.columns is ${columns}. Use a whole number from 1: how many widgets fit side by side.`
    );
  }

  const assertSpan = (where: string, span: GridSpan | undefined) => {
    if (span === undefined || span === "full") {
      return;
    }
    if (!(Number.isInteger(span) && span >= 1 && span <= columns)) {
      throw new Error(
        `admin-kit: ${where} has span ${span}. Use a whole number from 1 to ${columns} (dashboard.columns), or "full".`
      );
    }
  };
  for (const [key, spec] of Object.entries(dashboard.widgets)) {
    assertSpan(`dashboard widget "${key}"`, spec.span);
  }
  for (const [role, layout] of Object.entries(dashboard.layouts)) {
    for (const item of layout) {
      const name = "widget" in item ? item.widget : item.payloadWidget;
      assertSpan(`"${name}" in dashboard layout "${role}"`, item.span);
    }
  }
};
