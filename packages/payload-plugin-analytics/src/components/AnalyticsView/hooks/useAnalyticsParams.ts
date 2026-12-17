"use client";

import { usePathname, useSearchParams } from "next/navigation";
import type { DateRange, Comparison, DeviceCategory, DateRangePreset } from "../../../types/query";

export type AnalyticsTab = "overview" | "lead-actions" | "sessions" | "ab";

export interface SessionsFilters {
  hadLeadAction?: boolean;
  source?: string;
  device?: DeviceCategory;
  country?: string;
}

export interface UseAnalyticsParamsResult {
  tab: AnalyticsTab;
  dateRange: DateRange;
  comparison: Comparison;
  sessions: SessionsFilters;
  selectedExperiment: string | null;
  setTab: (tab: AnalyticsTab) => void;
  setDateRange: (range: DateRange) => void;
  setComparison: (cmp: Comparison) => void;
  setSessions: (filters: Partial<SessionsFilters>) => void;
  setSelectedExperiment: (manifestKey: string | null) => void;
}

const VALID_TABS = new Set<AnalyticsTab>(["overview", "lead-actions", "sessions", "ab"]);
const VALID_DEVICES = new Set<DeviceCategory>(["desktop", "mobile", "tablet", "other"]);
const VALID_PRESETS = new Set([
  "today",
  "yesterday",
  "last-7d",
  "last-14d",
  "last-30d",
  "last-90d",
]);

export function useAnalyticsParams(): UseAnalyticsParamsResult {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const rawTab = searchParams.get("tab") as AnalyticsTab;
  const tab: AnalyticsTab = VALID_TABS.has(rawTab) ? rawTab : "overview";

  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const rawPreset = searchParams.get("range") as DateRangePreset;
  const dateRange: DateRange =
    from && to ? { from, to } : { preset: VALID_PRESETS.has(rawPreset) ? rawPreset : "last-14d" };

  const rawComparison = searchParams.get("compare") as Comparison["kind"];
  const comparison: Comparison = { kind: rawComparison || "none" };

  const selectedExperiment = tab === "ab" ? searchParams.get("experiment") : null;

  const readSessionsFilters = (): SessionsFilters => {
    if (tab !== "sessions") return {};

    const filters: SessionsFilters = {};

    const hadLead = searchParams.get("hadLead");
    if (hadLead === "true") filters.hadLeadAction = true;

    const source = searchParams.get("src");
    if (source) filters.source = source;

    const device = searchParams.get("dev") as DeviceCategory | null;
    if (device && VALID_DEVICES.has(device)) filters.device = device;

    const country = searchParams.get("cnt");
    if (country) filters.country = country;

    return filters;
  };
  const sessions = readSessionsFilters();

  const writeParams = (patch: Record<string, string | null | undefined>) => {
    const next = new URLSearchParams(window.location.search);

    for (const [k, v] of Object.entries(patch)) {
      if (v == null || v === "") next.delete(k);
      else next.set(k, v);
    }

    const qs = next.toString();
    window.history.replaceState(null, "", `${pathname}${qs ? `?${qs}` : ""}`);
  };

  const setTab = (nextTab: AnalyticsTab) => {
    writeParams({ tab: nextTab });
  };

  const setDateRange = (range: DateRange) => {
    if ("preset" in range) {
      writeParams({
        range: range.preset,
        from: null,
        to: null,
      });
    } else {
      writeParams({
        range: null,
        from: range.from,
        to: range.to,
      });
    }
  };

  const setComparison = (cmp: Comparison) => {
    writeParams({ compare: cmp.kind || null });
  };

  const setSelectedExperiment = (manifestKey: string | null) => {
    writeParams({ experiment: manifestKey ?? null });
  };

  const setSessions = (filters: Partial<SessionsFilters>) => {
    writeParams({
      hadLead: filters.hadLeadAction ? "true" : filters.hadLeadAction === false ? null : undefined,
      src: filters.source ?? undefined,
      dev: filters.device ?? undefined,
      cnt: filters.country ?? undefined,
    });
  };

  return {
    tab,
    dateRange,
    comparison,
    sessions,
    selectedExperiment,
    setTab,
    setDateRange,
    setComparison,
    setSessions,
    setSelectedExperiment,
  };
}
