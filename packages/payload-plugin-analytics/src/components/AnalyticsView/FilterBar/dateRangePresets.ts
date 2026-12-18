import type { DateRangePreset } from "../../../types/query";

interface Preset {
  value: DateRangePreset;
  label: string;
}

export const PRESETS: Preset[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last-7d", label: "Last 7 days" },
  { value: "last-14d", label: "Last 14 days" },
  { value: "last-30d", label: "Last 30 days" },
  { value: "last-90d", label: "Last 90 days" },
];
