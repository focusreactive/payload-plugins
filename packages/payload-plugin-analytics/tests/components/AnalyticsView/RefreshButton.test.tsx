import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyticsKeys } from "../../../src/components/AnalyticsView/hooks/queries/keys";
import { RefreshButton } from "../../../src/components/AnalyticsView/RefreshButton";

const UPDATED_AT = new Date("2026-05-01T00:00:00.000Z").getTime();
const FIVE_MINUTES_MS = 5 * 60 * 1000;

afterEach(() => {
  vi.useRealTimers();
});

describe("RefreshButton", () => {
  it("counts the time since the last update from the moment it is drawn again", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(UPDATED_AT);
    const client = new QueryClient();
    client.setQueryData([...analyticsKeys.all, "kpis"], {}, { updatedAt: UPDATED_AT });
    const button = () => (
      <QueryClientProvider client={client}>
        <RefreshButton />
      </QueryClientProvider>
    );
    const view = render(button());
    expect(screen.getByRole("button")).toHaveTextContent("Updated just now");

    vi.setSystemTime(UPDATED_AT + FIVE_MINUTES_MS);
    view.rerender(button());

    expect(screen.getByRole("button")).toHaveTextContent("Updated 5 min ago");
  });
});
