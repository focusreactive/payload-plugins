import type { WidgetKind, WidgetSpecOf } from "../types.js";

type Input<K extends WidgetKind> =
  WidgetSpecOf<K> extends infer Spec ? (Spec extends unknown ? Omit<Spec, "kind"> : never) : never;

const kind =
  <K extends WidgetKind>(name: K) =>
  (spec: Input<K>): WidgetSpecOf<K> =>
    ({ kind: name, ...spec }) as unknown as WidgetSpecOf<K>;

export const metric = kind("metric");
export const metrics = kind("metrics");
export const timeSeries = kind("timeSeries");
export const breakdown = kind("breakdown");
export const rankedList = kind("rankedList");
export const recordList = kind("recordList");
export const queue = kind("queue");
export const contentHealth = kind("contentHealth");
export const quickActions = kind("quickActions");
export const photoCard = kind("photoCard");
export const heatmap = kind("heatmap");
export const recent = kind("recent");
export const scheduled = kind("scheduled");
export const stale = kind("stale");
export const custom = kind("custom");
