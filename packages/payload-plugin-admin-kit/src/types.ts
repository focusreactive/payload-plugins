import type {
  Field,
  PayloadComponent,
  PayloadRequest,
  StaticLabel,
  TypedUser,
  Where,
  WidgetWidth,
} from "payload";
import type { ReactNode } from "react";

import type { CSS_VARS, TOKEN_VARS } from "./constants";

type Label = StaticLabel;
type Roles = string[];

export type Image = { src: string; alt: string };

export type SidebarEntry = (
  | { collection: string; count?: true }
  | { global: string }
  | { queue: string; count?: boolean }
  | { view: string }
) & { label?: Label; icon?: PayloadComponent; roles?: Roles };

export type SidebarGroup = {
  label: Label;
  icon?: PayloadComponent;
  roles?: Roles;
  collapsible?: boolean;
  entries: SidebarEntry[];
};

export type SidebarSection = { title?: Label; roles?: Roles; groups: SidebarGroup[] };

export type SidebarOptions = { sections: SidebarSection[]; hidden?: string[] };

export type QueueOptions = {
  collection: string;
  preset: string;
  label: Label;
  icon?: PayloadComponent;
};

export type ViewOptions = {
  path: `/${string}`;
  Component: PayloadComponent;
  label: Label;
  roles: Roles;
  icon?: PayloadComponent;
};

export type ElevationStep =
  | 0
  | 50
  | 100
  | 150
  | 200
  | 250
  | 300
  | 350
  | 400
  | 450
  | 500
  | 550
  | 600
  | 650
  | 700
  | 750
  | 800
  | 850
  | 900
  | 950
  | 1000;

export type ColorTokens = {
  canvas: string;
  surface: string;
  input: string;
  ink: string;
  muted?: string;
  line?: string;
  accent: string;
  accentHover: string;
  accentInk: string;
  accentSoft: string;
  tint: string;
  sidebar: string;
  sidebarHover: string;
  sidebarInk: string;
  sidebarRow: string;
  sidebarMuted: string;
  sidebarRail: string;
  sidebarLine?: string;
  chip: string;
  chipHover: string;
  chipInk: string;
  feature: string;
  featureGrid: string;
  featureInk: string;
  featureMuted: string;
  chartCurrent: string;
  chartPrevious: string;
  chartInspect: string;
  thumb: string;
  overlay: string;
  photoOverlay: string;
  photoCaption?: string;
  photoLink?: string;
  positive: string;
  warning: string;
  negative: string;
};

export type ColorToken = keyof ColorTokens;

export type ThemeTokens = ColorTokens & {
  breakdown: string[];
  shadowCard: string;
  shadowOverlay: string;
  elevation?: Partial<Record<ElevationStep, string>>;
};

export type FontOptions = { display?: string; body?: string; mono?: string };

export type RadiusOptions = { s: number; m: number; l: number };

export type CssVar =
  | (typeof TOKEN_VARS)[ColorToken]
  | (typeof CSS_VARS)[keyof typeof CSS_VARS]
  | `--ak-breakdown-${number}`;

export type BrandingOptions = {
  titleSuffix?: string;
  favicon?: string;
  logo?: Image;
  icon?: Image;
  login?: { image?: Image; tagline?: Label };
  tokens?: { light: ThemeTokens; dark: ThemeTokens };
  fonts?: FontOptions;
  radius?: RadiusOptions;
};

export type SearchSource = {
  collection: string;
  fields: string[];
  title?: string;
  subtitle?: string;
  image?: string;
  label?: Label;
  roles?: Roles;
  limit?: number;
};

export type SearchOptions = { sources: SearchSource[] };

export type SearchItem = {
  id: string;
  title: string;
  subtitle?: string;
  image?: Image;
  href: string;
};

export type SearchGroup = { group: string; label: string; items: SearchItem[] };

export type SearchResponse = { groups: SearchGroup[] };

export type CreateEntry = string | { collection: string; label?: Label; roles?: Roles };

export type CreateOptions = { collections: CreateEntry[] };

export type CreateItem = { slug: string; label: string };

export type StatusTone = "neutral" | "accent" | "positive" | "warning" | "negative";

export type ListOptions = { chips?: { presets: string[] } };

export type StatusCellProps = { tones?: Record<string, StatusTone> };

export type StackedCellProps = { secondary: string; mono?: boolean };

export type StatusStepsProps = { tones?: Record<string, StatusTone>; dates?: string[] };

export type Bucket = "day" | "week";

export type Range = {
  days: number;
  from: Date;
  to: Date;
  previous: { from: Date; to: Date };
};

export type CountBy = "document" | "row";

export type AggregateArgs = {
  collection: string;
  where?: Where;
  date?: string;
  range?: Range;
  bucket?: Bucket;
  compare?: boolean;
  groupBy?: string;
  sum?: string;
  countBy?: CountBy;
  draft?: boolean;
  maxRows?: number;
};

export type AggregateBucket = {
  start: string;
  value: number;
  previous?: number;
  groups?: Record<string, number>;
  other?: number;
};

export type AggregateGroup = { key: string; label: string; value: number; previous?: number };

export type AggregateOther = { label: string; value: number; previous?: number };

export type AggregateResult = {
  mode: "rows" | "counts";
  total: number;
  previousTotal?: number;
  buckets?: AggregateBucket[];
  groups?: AggregateGroup[];
  other?: AggregateOther;
};

export type FrameState = "ready" | "loading" | "empty" | "no-access" | "error";

export type WidgetState<M> =
  | { state: "ready"; model: M }
  | { state: "empty" }
  | { state: "no-access"; label: string }
  | { state: "error"; message?: string; href?: string };

export type MetricModel = {
  value: number;
  previous?: number;
  spark?: number[];
  href?: string;
};

export type MetricsModel = {
  items: { key: string; label: string; result: WidgetState<MetricModel> }[];
};

export type SeriesPoint = {
  start: string;
  current: number;
  previous?: number;
  values?: Record<string, number>;
};

export type SeriesModel = {
  bucket: Bucket;
  points: SeriesPoint[];
  total: number;
  previousTotal?: number;
  series?: { key: string; label: string }[];
  href?: string;
};

export type BreakdownGroup = { key: string; label: string; value: number; href?: string };

export type BreakdownModel = { total: number; groups: BreakdownGroup[]; other?: number };

export type RankedRow = {
  key: string;
  label: string;
  value: number;
  previous?: number;
  image?: Image;
  href?: string;
};

export type RankedModel = { rows: RankedRow[]; total?: number; href?: string };

export type RowStatus = { value: string; label: string; tone?: StatusTone };

export type RowAside = { kind: "text"; text: string } | { kind: "age" | "date"; date: string };

export type RowItem = {
  id: string;
  title: string;
  href: string;
  meta?: string;
  status?: RowStatus;
  aside?: RowAside;
  image?: Image;
  late?: boolean;
};

export type RowsModel = { rows: RowItem[]; total?: number; href?: string };

export type HealthModel = { checks: { label: string; count: number; href?: string }[] };

export type ActionsModel = { items: CreateItem[] };

export type PhotoModel = {
  title: string;
  href: string;
  eyebrow?: string;
  meta?: string;
  image?: Image;
};

export type HeatmapModel = {
  rows: string[];
  columns: string[];
  cells: number[][];
  max: number;
};

export type LoadArgs = { req: PayloadRequest; range: Range };

export type Loader<M> = (args: LoadArgs) => Promise<M | undefined>;

type Queried<Query, Model> =
  | (Query & { load?: undefined })
  | (Partial<Query> & { load: Loader<Model> });

export type WidgetLink = "list" | { preset: string } | { href: string };

export type RowGlyph = "document" | "person" | "calendar";

export type RowSpec = {
  title: string;
  glyph?: RowGlyph;
  meta?: string | string[];
  status?: string;
  aside?: { field: string } | "age" | "date";
  image?: string;
};

type WidgetBase = {
  label: Label;
  description?: Label;
  linkLabel?: Label;
  empty?: Label;
  minWidth?: WidgetWidth;
  roles?: Roles;
};

type DataBase = WidgetBase & { where?: Where; draft?: boolean };

export type MetricSpec = DataBase & {
  kind: "metric";
  date?: string;
  compare?: "previous-period";
  sum?: string;
  icon?: PayloadComponent;
  link?: WidgetLink;
  spark?: boolean;
} & Queried<{ collection: string }, MetricModel>;

export type MetricsSpec = WidgetBase & { kind: "metrics"; items: string[] };

export type TimeSeriesSpec = DataBase & {
  kind: "timeSeries";
  bucket?: "auto" | Bucket;
  compare?: "previous-period";
  sum?: string;
  mark?: "line" | "columns";
  tone?: "default" | "feature";
  link?: WidgetLink;
} & Queried<{ collection: string; date: string }, SeriesModel>;

export type BreakdownSpec = DataBase & {
  kind: "breakdown";
  date?: string;
  order?: string[];
  top?: number;
  rest?: boolean;
  form?: "segmented" | "bars";
  sum?: string;
  countBy?: CountBy;
  link?: WidgetLink;
} & Queried<{ collection: string; groupBy: string }, BreakdownModel>;

export type RankedListSpec = DataBase & {
  kind: "rankedList";
  date?: string;
  image?: string;
  top?: number;
  sum?: string;
  countBy?: CountBy;
  compare?: "previous-period";
  link?: WidgetLink;
} & Queried<{ collection: string; groupBy: string }, RankedModel>;

export type RecordListSpec = DataBase & {
  kind: "recordList";
  date?: string;
  limit?: number;
  link?: WidgetLink;
} & Queried<{ collection: string; sort: string; row: RowSpec }, RowsModel>;

export type QueueSpec = WidgetBase & {
  kind: "queue";
  queue: string;
  draft?: boolean;
  limit?: number;
  row?: RowSpec;
  lateAfterHours?: number;
  load?: Loader<RowsModel>;
};

export type ContentHealthSpec = WidgetBase & {
  kind: "contentHealth";
  checks: { label: Label; collection: string; where: Where; link?: WidgetLink }[];
};

export type QuickActionsSpec = WidgetBase & { kind: "quickActions"; collections?: CreateEntry[] };

export type PhotoCardSpec = DataBase & {
  kind: "photoCard";
  sort?: string;
  title?: string;
  eyebrow?: Label;
} & Queried<{ collection: string; image: string }, PhotoModel>;

export type HeatmapSpec = DataBase & {
  kind: "heatmap";
  rows?: "weekday";
  columns?: "hour";
  bins?: number;
} & Queried<{ collection: string; date: string }, HeatmapModel>;

export type RecentSpec = WidgetBase & {
  kind: "recent";
  collections: string[];
  draft?: boolean;
  limit?: number;
  range?: boolean;
};

export type ScheduledSpec = WidgetBase & {
  kind: "scheduled";
  collections?: string[];
  globals?: string[];
  queue?: string;
};

export type StaleSpec = WidgetBase & {
  kind: "stale";
  collections: string[];
  days: number;
  draft?: boolean;
};

export type CustomSpec = WidgetBase & {
  kind: "custom";
  Component: PayloadComponent;
  fields?: Field[];
  maxWidth?: WidgetWidth;
};

export type WidgetSpec =
  | MetricSpec
  | MetricsSpec
  | TimeSeriesSpec
  | BreakdownSpec
  | RankedListSpec
  | RecordListSpec
  | QueueSpec
  | ContentHealthSpec
  | QuickActionsSpec
  | PhotoCardSpec
  | HeatmapSpec
  | RecentSpec
  | ScheduledSpec
  | StaleSpec
  | CustomSpec;

export type WidgetKind = WidgetSpec["kind"];

export type WidgetSpecOf<K extends WidgetKind> = Extract<WidgetSpec, { kind: K }>;

export type LayoutItem =
  | { widget: string; width: WidgetWidth }
  | { payloadWidget: string; width: WidgetWidth; data?: Record<string, unknown> };

export type DashboardLayouts = { default: LayoutItem[] } & Record<string, LayoutItem[]>;

export type DashboardHeader = { eyebrow?: Label; title: Label; description?: Label };

export type DashboardOptions = {
  ranges?: number[];
  defaultRange?: number;
  header?: { default: DashboardHeader } & Record<string, DashboardHeader>;
  widgets: Record<string, WidgetSpec>;
  layouts: DashboardLayouts;
};

export type SettingsEntry = ({ collection: string } | { global: string }) & {
  label?: Label;
  description?: Label;
  icon?: PayloadComponent;
  roles?: Roles;
};

export type SettingsOptions = { entries: SettingsEntry[] };

export type LayoutPref = {
  id: string;
  width: WidgetWidth;
  minWidth?: WidgetWidth;
  maxWidth?: WidgetWidth;
  data?: Record<string, unknown>;
};

export type DashboardSettings = {
  widgets: {
    key: string;
    slug: string;
    label: string;
    description?: string;
    items?: string[];
    defaultWidth: WidgetWidth;
    minWidth?: WidgetWidth;
    maxWidth?: WidgetWidth;
  }[];
  layout: LayoutPref[];
  roleDefaults: string[];
  newDefaults: string[];
  saved: boolean;
  recorded: string[];
};

export type AdminKitOptions = {
  roles?: (user: TypedUser | null | undefined) => string[];
  sidebar?: SidebarOptions;
  queues?: Record<string, QueueOptions>;
  views?: Record<string, ViewOptions>;
  branding?: BrandingOptions;
  search?: SearchOptions;
  create?: CreateOptions;
  lists?: Record<string, ListOptions>;
  settings?: SettingsOptions;
  dashboard?: DashboardOptions;
};

export type ResolvedEntry = {
  id: string;
  href: string;
  label: string;
  count?: number;
  icon: ReactNode;
  active: "path" | { preset: string };
};

export type ResolvedGroup = {
  label: string;
  icon: ReactNode;
  reserveIcon: boolean;
  collapsible?: boolean;
  entries: ResolvedEntry[];
};

export type ResolvedSection = { title?: string; groups: ResolvedGroup[] };

export type ResolvedSidebar = {
  sections: ResolvedSection[];
  current?: { path: string; preset: string };
};
