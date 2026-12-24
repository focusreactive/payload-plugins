import type { ColorToken } from "./types";

export const PLUGIN = "admin-kit";

export const NAMESPACE = "adminKit";

export const RSC = "@focus-reactive/payload-plugin-admin-kit/rsc";

export const SLUG_PREFIX = "admin-kit-";

export const widgetSlug = (key: string): `${typeof SLUG_PREFIX}${string}` => `${SLUG_PREFIX}${key}`;

export const SEARCH_ROUTE = "/search";

export const SEARCH_PATH = `/${PLUGIN}${SEARCH_ROUTE}` as const;

export const SEARCH_QUERY = { min: 2, max: 80 } as const;

export const SEARCH_LIMIT = 10;

export const DASHBOARD_SETTINGS_ROUTE = "/dashboard-settings";

export const SETTINGS_PATH = `/${PLUGIN}${DASHBOARD_SETTINGS_ROUTE}` as const;

export const RANGE_PARAM = "range";

export const DAY = 24 * 60 * 60 * 1000;

export const DEFAULT_RANGES = [7, 30, 90] as const;

export const DEFAULT_RANGE = 30;

export const QUEUE_SORT = "createdAt";

export const READ_LIMIT_MS = { page: 10_000, widget: 30_000 } as const;

export const SETTINGS_REQUEST_MS = 15_000;

export const MAX_ROWS = 10_000;

export const TOKEN_VARS = {
  canvas: "--ak-canvas",
  surface: "--ak-surface",
  input: "--ak-input",
  ink: "--ak-ink",
  muted: "--ak-muted",
  line: "--ak-line",
  accent: "--ak-accent",
  accentHover: "--ak-accent-hover",
  accentInk: "--ak-accent-ink",
  accentSoft: "--ak-accent-soft",
  tint: "--ak-tint",
  sidebar: "--ak-sidebar",
  sidebarHover: "--ak-sidebar-hover",
  sidebarInk: "--ak-sidebar-ink",
  sidebarRow: "--ak-sidebar-row",
  sidebarMuted: "--ak-sidebar-muted",
  sidebarRail: "--ak-sidebar-rail",
  sidebarLine: "--ak-sidebar-line",
  chip: "--ak-chip",
  chipHover: "--ak-chip-hover",
  chipInk: "--ak-chip-ink",
  feature: "--ak-feature",
  featureGrid: "--ak-feature-grid",
  featureInk: "--ak-feature-ink",
  featureMuted: "--ak-feature-muted",
  chartCurrent: "--ak-chart-current",
  chartPrevious: "--ak-chart-previous",
  chartInspect: "--ak-chart-inspect",
  thumb: "--ak-thumb",
  overlay: "--ak-overlay",
  photoOverlay: "--ak-photo-overlay",
  photoCaption: "--ak-photo-caption",
  photoLink: "--ak-photo-link",
  positive: "--ak-positive",
  warning: "--ak-warning",
  negative: "--ak-negative",
} as const satisfies Record<ColorToken, `--ak-${string}`>;

export const CSS_VARS = {
  featureLink: "--ak-feature-link",
  shadowCard: "--ak-shadow-card",
  shadowOverlay: "--ak-shadow-overlay",
  fontDisplay: "--ak-font-display",
  fontBody: "--ak-font-body",
  fontMono: "--ak-font-mono",
  gutter: "--ak-gutter",
  gap: "--ak-gap",
  contentMax: "--ak-content-max",
  headerHeight: "--ak-header-height",
  docBarHeight: "--ak-doc-bar-height",
} as const;

// TSX cannot read the palette length from CSS, so tokensCss fills every slot by cycling the palette.
export const BREAKDOWN_SLOTS = 8;

export const breakdownVar = (index: number): `--ak-breakdown-${number}` =>
  `--ak-breakdown-${(index % BREAKDOWN_SLOTS) + 1}`;
