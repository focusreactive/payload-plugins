import type { WidgetWidth } from "payload";

import type { DashboardSettings, LayoutPref, WidgetSpec } from "../types.js";

export type SettingsWidget = DashboardSettings["widgets"][number] &
  Pick<LayoutPref, "minWidth" | "maxWidth">;

export type SettingsState = Omit<DashboardSettings, "widgets"> & {
  widgets: SettingsWidget[];
  saved: boolean;
  recorded: string[];
};

export type LayoutValue = { layouts?: LayoutPref[] | null; adminKit?: { defaults?: string[] } };

const WIDTHS: WidgetWidth[] = ["x-small", "small", "medium", "large", "x-large", "full"];

const KIND_WIDTHS: Partial<Record<WidgetSpec["kind"], WidgetWidth>> = {
  metrics: "full",
  timeSeries: "large",
  heatmap: "large",
  photoCard: "large",
};

export const slugOfId = (id: string): string => id.slice(0, id.lastIndexOf("-"));

export const clampWidth = (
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
  { on, roleSlugs, now }: { on: boolean; roleSlugs: string[]; now: number }
): LayoutPref[] => {
  const shown = layout.some((item) => slugOfId(item.id) === widget.slug);
  if (!on) {
    return layout.filter((item) => slugOfId(item.id) !== widget.slug);
  }
  if (shown) {
    return layout;
  }

  const added: LayoutPref = {
    id: `${widget.slug}-${now}`,
    width: widget.defaultWidth,
    minWidth: widget.minWidth ?? "x-small",
    maxWidth: widget.maxWidth ?? "full",
  };
  const position = roleSlugs.indexOf(widget.slug);
  if (position === -1) {
    return [...layout, added];
  }

  const before = new Set(roleSlugs.slice(0, position));
  const after = layout.reduce(
    (last, item, index) => (before.has(slugOfId(item.id)) ? index + 1 : last),
    0
  );
  return [...layout.slice(0, after), added, ...layout.slice(after)];
};

export const newDefaults = ({
  saved,
  roleDefaults,
  slugFor,
}: {
  saved: LayoutValue | undefined;
  roleDefaults: string[];
  slugFor: (key: string) => string;
}): string[] => {
  const layouts = saved?.layouts;
  if (!Array.isArray(layouts)) {
    return [];
  }
  const recorded = new Set(saved?.adminKit?.defaults);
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
