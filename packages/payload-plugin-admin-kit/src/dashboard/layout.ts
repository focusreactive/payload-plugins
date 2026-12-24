import type { WidgetWidth } from "payload";

import type { DashboardSettings, LayoutPref, WidgetSpec } from "../types";

export type SettingsWidget = DashboardSettings["widgets"][number];

export type SettingsState = DashboardSettings;

export type LayoutValue = { layouts?: LayoutPref[] | null; adminKit?: { defaults?: string[] } };

const WIDTHS: WidgetWidth[] = ["x-small", "small", "medium", "large", "x-large", "full"];

const KIND_WIDTHS: Partial<Record<WidgetSpec["kind"], WidgetWidth>> = {
  metrics: "full",
  timeSeries: "large",
  heatmap: "large",
  photoCard: "large",
};

export const slugOfId = (id: string): string => id.slice(0, id.lastIndexOf("-"));

const placesOf = (layout: LayoutPref[]): string[] => {
  const seen = new Map<string, number>();
  return layout.map(({ id }) => {
    const slug = slugOfId(id);
    const occurrence = (seen.get(slug) ?? 0) + 1;
    seen.set(slug, occurrence);
    return `${slug}#${occurrence}`;
  });
};

const clampWidth = (
  width: WidgetWidth,
  minWidth?: WidgetWidth,
  maxWidth?: WidgetWidth
): WidgetWidth => {
  const at = (value: WidgetWidth | undefined, fallback: number) =>
    value ? WIDTHS.indexOf(value) : fallback;
  const raised = Math.max(at(width, 0), at(minWidth, 0));
  return WIDTHS[Math.min(raised, at(maxWidth, WIDTHS.length - 1))] ?? width;
};

export const defaultWidth = (spec: WidgetSpec): WidgetWidth =>
  clampWidth(
    KIND_WIDTHS[spec.kind] ?? "small",
    spec.minWidth,
    spec.kind === "custom" ? spec.maxWidth : undefined
  );

export const toggleWidget = (
  layout: LayoutPref[],
  widget: Pick<SettingsWidget, "slug" | "defaultWidth" | "minWidth" | "maxWidth">,
  { on, roleLayout, now }: { on: boolean; roleLayout: LayoutPref[]; now: number }
): LayoutPref[] => {
  const shown = layout.some((item) => slugOfId(item.id) === widget.slug);
  if (!on) {
    return layout.filter((item) => slugOfId(item.id) !== widget.slug);
  }
  if (shown) {
    return layout;
  }

  const inRole = roleLayout.flatMap((item, position) =>
    slugOfId(item.id) === widget.slug ? [{ item, position }] : []
  );
  if (inRole.length === 0) {
    const added: LayoutPref = {
      id: `${widget.slug}-${now}`,
      width: widget.defaultWidth,
      minWidth: widget.minWidth ?? "x-small",
      maxWidth: widget.maxWidth ?? "full",
    };
    return [...layout, added];
  }

  const rolePlaces = placesOf(roleLayout);
  return inRole.reduce((restored, { item, position }, index) => {
    const before = new Set(rolePlaces.slice(0, position));
    const after = placesOf(restored).reduce(
      (last, place, at) => (before.has(place) ? at + 1 : last),
      0
    );
    const added = { ...item, id: `${widget.slug}-${now + index}` };
    return [...restored.slice(0, after), added, ...restored.slice(after)];
  }, layout);
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export const storedLayout = (
  value: unknown
): { layouts: LayoutPref[] | undefined; defaults: string[] } => {
  const { layouts, adminKit } = isRecord(value) ? value : {};
  const defaults = isRecord(adminKit) ? adminKit.defaults : undefined;
  return {
    layouts: Array.isArray(layouts)
      ? layouts.filter((item): item is LayoutPref => isRecord(item) && typeof item.id === "string")
      : undefined,
    defaults:
      Array.isArray(defaults) && defaults.every((key) => typeof key === "string") ? defaults : [],
  };
};

export const newDefaults = ({
  saved,
  roleDefaults,
  slugFor,
}: {
  saved: unknown;
  roleDefaults: string[];
  slugFor: (key: string) => string;
}): string[] => {
  const { layouts, defaults } = storedLayout(saved);
  if (!layouts) {
    return [];
  }
  const recorded = new Set(defaults);
  const shown = new Set(layouts.map((item) => slugOfId(item.id)));
  return roleDefaults.filter((key) => !(recorded.has(key) || shown.has(slugFor(key))));
};

export const recordedDefaults = ({
  recorded,
  roleDefaults,
  newDefaults: fresh,
  toggled,
}: {
  recorded: string[];
  roleDefaults: string[];
  newDefaults: string[];
  toggled: string;
}): string[] => [
  ...new Set([...recorded, ...roleDefaults.filter((key) => !fresh.includes(key)), toggled]),
];
