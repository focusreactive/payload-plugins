// @vitest-environment jsdom
import { cleanup, fireEvent, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { WorldRules } from "../../../../entities/translation/__tests__/stub-world/model/index.js";
import { barOf, openPanel, rowOf, seeded, show } from "./panel.fixture.js";

vi.mock("@payloadcms/ui", () => ({ useDocumentInfo: () => ({ lastUpdateTime: 0 }) }));

const MESSAGE =
  "The provider refused the request.\nRate limit reached.\nSee https://example.com/docs/errors/rate-limits";

const failing = (failureMessage: string): WorldRules => {
  return { ...seeded({ status: "failed", locales: ["fr", "es"] }), failureMessage };
};

const sharedParentOf = (first: Element, second: Element): Element | null => {
  let parent = first.parentElement;
  while (parent && !parent.contains(second)) parent = parent.parentElement;
  return parent;
};

const measured = (scrollHeight: number, clientHeight: number) => {
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(scrollHeight);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(clientHeight);
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the run bar after a failed run", () => {
  it("keeps the provider's line breaks in the message", async () => {
    show({ rules: failing(MESSAGE) });
    const dialog = await openPanel();

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toBe(`Français failed — ${MESSAGE}`);
  });

  it("groups Retry with the failed message, and the next run with its warning", async () => {
    show({ rules: failing(MESSAGE) });
    const dialog = await openPanel();
    const alert = await within(dialog).findByRole("alert");
    fireEvent.click(rowOf(dialog, "Deutsch").getByRole("checkbox", { name: /^Include/u }));

    const bar = barOf(dialog);
    const retry = bar.getByRole("button", { name: /^Retry/u });
    const translate = bar.getByRole("button", { name: /^Translate/u });
    const warning = bar.getByText("Starting a new run replaces the failed one", { exact: false });

    expect(sharedParentOf(alert, retry)?.contains(translate)).toBe(false);
    const nextRun = sharedParentOf(translate, warning);
    expect(nextRun?.contains(bar.getByRole("status"))).toBe(true);
    expect(nextRun?.contains(retry)).toBe(false);
  });

  it("offers the rest of a message cut at three lines, and folds it again", async () => {
    measured(120, 60);
    show({ rules: failing(MESSAGE) });
    const dialog = await openPanel();
    await within(dialog).findByRole("alert");

    const more = barOf(dialog).getByRole("button", { name: "Show details" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(more);

    const less = barOf(dialog).getByRole("button", { name: "Show less" });
    expect(less.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(less);
    expect(barOf(dialog).getByRole("button", { name: "Show details" })).toBeTruthy();
  });

  it("offers nothing more when the message fits", async () => {
    measured(40, 40);
    show({ rules: failing("Timed out.") });
    const dialog = await openPanel();
    await within(dialog).findByRole("alert");

    expect(barOf(dialog).queryByRole("button", { name: /^Show/u })).toBeNull();
  });
});
