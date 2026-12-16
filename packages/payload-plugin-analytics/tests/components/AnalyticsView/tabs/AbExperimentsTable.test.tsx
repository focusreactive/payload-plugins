import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AbExperimentsTable } from "../../../../src/components/AnalyticsView/tabs/ab/AbExperimentsTable";
import type { AbExperimentListRow } from "../../../../src/types/ab";

const STARTED_AT = "2026-05-01T00:00:00.000Z";
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const rows: AbExperimentListRow[] = [
  {
    manifestKey: "pricing-hero",
    parentTitle: "Pricing",
    startedAt: STARTED_AT,
    variantCount: 2,
    visitors: 1200,
    conversions: 84,
    bestRelativeLift: 0.12,
    bestSignificant: true,
    bestPValue: 0.01,
    srmPassed: true,
    srmPValue: 0.4,
    outcome: "collecting",
    lastUpdated: STARTED_AT,
  },
];

const noop = () => {};

afterEach(() => {
  vi.useRealTimers();
});

describe("AbExperimentsTable", () => {
  it("counts the days running and the time since the update as time passes, without being drawn again by its parent", () => {
    const startedAt = new Date(STARTED_AT).getTime();
    vi.useFakeTimers();
    vi.setSystemTime(startedAt + 2 * HOUR_MS);
    render(<AbExperimentsTable rows={rows} onOpen={noop} />);
    expect(screen.getByText("2h ago")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3 * DAY_MS - 2 * HOUR_MS);
    });

    expect(screen.getByText("3d ago")).toBeInTheDocument();
    expect(screen.getByText("3", { selector: "td" })).toBeInTheDocument();
  });
});
