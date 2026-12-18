// @vitest-environment jsdom
import { act, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AT, loadedPanel, rowOf, show } from "./panel.fixture";

vi.mock("@payloadcms/ui", () => ({ useDocumentInfo: () => ({ lastUpdateTime: 0 }) }));

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the time in an open panel", () => {
  it("counts the time since a translation as time passes, without the panel being drawn again by its parent", async () => {
    const translatedAt = new Date(AT).getTime();
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(translatedAt + HOUR_MS);
    show();
    const dialog = await loadedPanel();
    expect(rowOf(dialog, "Deutsch").getByText("1 hour ago")).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(2 * DAY_MS - HOUR_MS);
    });

    expect(rowOf(dialog, "Deutsch").getByText("2 days ago")).toBeTruthy();
  });
});
