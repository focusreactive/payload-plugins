// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HistoryList } from "../src/components/document/HistoryList";
import type { People } from "../src/components/shared/format";
import type { InstanceView } from "../src/types";

vi.mock("@payloadcms/ui", () => {
  const config = { routes: { api: "/api" } };
  const translation = { t: (key: string) => key, i18n: { language: "en" } };
  return {
    ChevronIcon: () => null,
    toast: { error: vi.fn() },
    useAuth: () => ({ user: { id: 1 } }),
    useConfig: () => ({ config }),
    useTranslation: () => translation,
  };
});

const local = (day: number, hour: number) => new Date(2026, 0, day, hour);

const VIEW = {
  id: 1,
  olderHistory: 0,
  titles: {},
  history: [
    {
      seq: 1,
      at: local(5, 9).toISOString(),
      actor: { system: true },
      type: "completed",
      stage: "review",
    },
  ],
} as unknown as InstanceView;

const PEOPLE: People = {};

const dayHeading = () => screen.getByRole("heading", { level: 4 }).textContent;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the history of a run", () => {
  it("names the day of an entry from the day the list is drawn again", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(local(5, 10));
    const list = () => <HistoryList people={PEOPLE} view={VIEW} />;
    const view = render(list());
    expect(dayHeading()).toMatch(/timelineToday$/u);

    vi.setSystemTime(local(6, 10));
    view.rerender(list());

    expect(dayHeading()).toMatch(/timelineYesterday$/u);
  });
});
