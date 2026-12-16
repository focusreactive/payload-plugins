import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyticsKeys } from "../../../src/components/AnalyticsView/hooks/queries/keys";
import { RefreshButton } from "../../../src/components/AnalyticsView/RefreshButton";

const UPDATED_AT = new Date("2026-05-01T00:00:00.000Z").getTime();
const FIVE_MINUTES_MS = 5 * 60 * 1000;

afterEach(() => {
  vi.useRealTimers();
});

describe("RefreshButton", () => {
  it("counts the time since the last update as the minutes pass, without being drawn again by its parent", () => {
    vi.useFakeTimers();
    vi.setSystemTime(UPDATED_AT);
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    client.setQueryData([...analyticsKeys.all, "kpis"], {}, { updatedAt: UPDATED_AT });
    render(
      <QueryClientProvider client={client}>
        <RefreshButton />
      </QueryClientProvider>
    );
    expect(screen.getByRole("button")).toHaveTextContent("Updated just now");

    act(() => {
      vi.advanceTimersByTime(FIVE_MINUTES_MS);
    });

    expect(screen.getByRole("button")).toHaveTextContent("Updated 5 min ago");
  });
});
