// @vitest-environment jsdom
import { cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { hintOf } from "../../../../shared/ui/Hint/__tests__/hint.fixture";
import type { WorldRules } from "../../../../entities/translation/__tests__/stub-world/model/index";
import { barOf, openPanel, rowOf, seeded, show } from "./panel.fixture";

vi.mock("@payloadcms/ui", () => ({ useDocumentInfo: () => ({ lastUpdateTime: 0 }) }));

const MESSAGE =
  "The provider refused the request.\nRate limit reached.\nSee https://example.com/docs/errors/rate-limits";

const failing = (failureMessage: string): WorldRules => {
  return { ...seeded({ status: "failed", locales: ["fr", "es"] }), failureMessage };
};

const REPLACES =
  "Starting a new run replaces the failed one — Français and Español stay untranslated.";

const measured = (scrollWidth: number, clientWidth: number) => {
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(scrollWidth);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(clientWidth);
};

const tick = (dialog: HTMLElement, label: string) => {
  fireEvent.click(rowOf(dialog, label).getByRole("checkbox", { name: /^Include/u }));
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the run bar after a failed run", () => {
  it("names the failed locale on the line and leaves the reason to the locale's row", async () => {
    show({ rules: failing(MESSAGE) });
    const dialog = await openPanel();
    const alert = await within(dialog).findByRole("alert");
    const bar = barOf(dialog);

    expect(alert.textContent).toBe("Français failed");
    expect(bar.queryByRole("button", { name: /^Why/u })).toBeNull();
    expect(bar.queryByRole("button", { name: /^Show/u })).toBeNull();
    expect(bar.queryByText("Rate limit reached", { exact: false })).toBeNull();
    expect(
      rowOf(dialog, "Français").getAllByText(
        (_, node) => node?.textContent === `Failed — ${MESSAGE}`
      )
    ).not.toEqual([]);
  });

  it("holds the line, Retry and the split Translate in one row, in that order", async () => {
    show({ rules: failing(MESSAGE) });
    const dialog = await openPanel();
    const alert = await within(dialog).findByRole("alert");
    tick(dialog, "Nederlands");

    const bar = barOf(dialog);
    const row = alert.closest("section > div");
    const names = within(row as HTMLElement)
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent);

    expect(names).toEqual([
      "Retry the translation of Français and Español",
      "Translate Nederlands",
      "More ways to translate",
    ]);
    expect(row?.parentElement?.children).toHaveLength(1);
    expect(bar.getByRole("button", { name: /^Retry/u }).textContent).toBe("Retry all 2");
  });

  it("says just Retry when the failed run held one locale, named and described as before", async () => {
    show({ rules: { ...seeded({ status: "failed", locales: ["fr"] }), failureMessage: MESSAGE } });
    const dialog = await openPanel();
    await within(dialog).findByRole("alert");

    const retry = barOf(dialog).getByRole("button", {
      name: "Retry the translation of Français",
      description: "Repeats the translation of Français.",
    });
    expect(retry.textContent).toBe("Retry");
  });

  it("describes Retry by what it repeats, not by the replaced-run warning", async () => {
    show({ rules: failing(MESSAGE) });
    const dialog = await openPanel();
    await within(dialog).findByRole("alert");

    expect(
      barOf(dialog).getByRole("button", {
        name: "Retry the translation of Français and Español",
        description: "Repeats the translation of Français and Español.",
      })
    ).toBeTruthy();
    expect(barOf(dialog).queryByRole("button", { description: REPLACES })).toBeNull();
  });

  it("keeps the replaced-run warning off the bar's face, as the operable Translate's description", async () => {
    show({ rules: failing(MESSAGE) });
    const dialog = await openPanel();
    await within(dialog).findByRole("alert");
    tick(dialog, "Nederlands");

    const bar = barOf(dialog);
    const translate = bar.getByRole("button", { name: "Translate Nederlands" });
    expect(
      bar
        .queryAllByText("Starting a new run replaces the failed one", { exact: false })
        .filter((node) => node.closest("[hidden]") === null)
    ).toEqual([]);
    expect(bar.getByRole("button", { name: "Translate Nederlands", description: REPLACES })).toBe(
      translate
    );
    expect(translate.getAttribute("aria-disabled")).toBe("false");
  });

  it("says to tick a locale on the Translate itself, described by the next step", async () => {
    show({ rules: failing(MESSAGE) });
    const dialog = await openPanel();
    await within(dialog).findByRole("alert");

    const bar = barOf(dialog);
    const translate = bar.getByRole("button", { name: "Tick a locale" });
    expect(translate.getAttribute("aria-disabled")).toBe("true");
    expect(bar.getByRole("button", { description: "Tick a locale to translate" })).toBe(translate);
  });

  it.each([
    ["nothing ticked", []],
    ["a locale ready to start", ["Deutsch"]],
  ])("draws no popover trigger in the failed bar with %s", async (_, ticked) => {
    show({ rules: failing(MESSAGE) });
    const dialog = await openPanel();
    await within(dialog).findByRole("alert");
    for (const label of ticked) tick(dialog, label);

    const bar = barOf(dialog);
    expect(bar.queryByRole("button", { name: "How a run works" })).toBeNull();
    expect(bar.queryByRole("button", { name: /^Why/u })).toBeNull();
  });

  it("shows a refused start above the failure line, which stays", async () => {
    const { repository } = show({ rules: failing(MESSAGE) });
    vi.spyOn(repository, "enqueueDocument").mockRejectedValue(new Error("The server said no"));
    const dialog = await openPanel();
    const failure = await within(dialog).findByRole("alert");
    tick(dialog, "Nederlands");

    fireEvent.click(barOf(dialog).getByRole("button", { name: "Translate Nederlands" }));

    await waitFor(() => expect(barOf(dialog).getAllByRole("alert")).toHaveLength(2));
    const [refusal, stays] = barOf(dialog).getAllByRole("alert");
    expect(refusal?.textContent).toBe("The server said no");
    expect(stays).toBe(failure);
    expect(refusal?.closest("section > div")).toBe(failure.closest("section > div"));
  });

  it("gives the cut line its full text as a hint", async () => {
    measured(900, 300);
    show({ rules: failing(MESSAGE) });
    const dialog = await openPanel();
    const alert = await within(dialog).findByRole("alert");

    expect(await hintOf(alert)).toBe("Français failed");
    expect(alert.closest("section > div")?.parentElement?.children).toHaveLength(1);
  });
});
