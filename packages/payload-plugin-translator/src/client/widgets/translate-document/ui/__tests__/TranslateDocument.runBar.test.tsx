// @vitest-environment jsdom
import { focusManager } from "@tanstack/react-query";
import { act, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { expectNoHint, hintOf } from "../../../../shared/ui/Hint/__tests__/hint.fixture";
import type { SeededRun } from "../../../../entities/translation/__tests__/stub-world/model/index";
import { SCENARIOS } from "../../../../entities/translation/__tests__/stub-world/scenarios/index";
import { EnqueueDocumentInputSchema } from "../../../../../server/features/enqueue-translation/model";
import { ApiRequestError } from "../../../../shared/api/errors/ApiRequestError";
import {
  AT,
  CONTENTS,
  EVERY_ABILITY,
  barOf,
  loadedPanel,
  openPanel,
  rowOf,
  seeded,
  show,
  tracked,
  world,
} from "./panel.fixture";

const saved = vi.hoisted(() => ({ time: 0 }));
const SIX_MINUTES_MS = 6 * 60 * 1000;

vi.mock("@payloadcms/ui", () => ({ useDocumentInfo: () => ({ lastUpdateTime: saved.time }) }));

afterEach(() => {
  cleanup();
  saved.time = 0;
  vi.useRealTimers();
});

const include = (dialog: HTMLElement, label: string) => {
  return rowOf(dialog, label).queryByRole("checkbox", { name: `Include ${label} in the run` });
};

type Check = "checked" | "mixed" | "unchecked";

const checkOf = (dialog: HTMLElement, label: string): Check | null => {
  const box = include(dialog, label);
  if (!(box instanceof HTMLInputElement)) return null;
  if (box.indeterminate && box.checked) throw new Error(`${label} is both checked and mixed`);
  if (box.indeterminate) return "mixed";
  return box.checked ? "checked" : "unchecked";
};

const clickInclude = (dialog: HTMLElement, label: string) => {
  const box = include(dialog, label);
  if (!box) throw new Error(`no checkbox for ${label}`);
  fireEvent.click(box);
};

const barButton = (dialog: HTMLElement, name: RegExp | string) => {
  return barOf(dialog).getByRole("button", { name });
};

describe("the run bar", () => {
  it.each<[string, SeededRun | null]>([
    ["idle", null],
    ["queued", { status: "queued", locales: ["de"] }],
    ["translating", { status: "running", locales: ["de"] }],
    ["failed", { status: "failed", locales: ["fr", "es"] }],
  ])("sits between the header and the rows when %s", async (_, run) => {
    show({ rules: seeded(run) });
    const dialog = await loadedPanel();

    const bar = within(dialog).getByRole("region", { name: "Translation run" });
    const header = within(dialog).getByRole("heading", { name: "Translations" }).parentElement;
    const rows = dialog.querySelector("ul");
    expect(header?.nextElementSibling).toBe(bar);
    expect(bar.compareDocumentPosition(rows!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(dialog).queryByText("is under way", { exact: false })).toBeNull();
  });

  it("ticks the behind and empty locales, sums them, and names them on its button", async () => {
    show();
    const dialog = await loadedPanel();

    expect(
      ["Français", "Español", "Nederlands", "Deutsch"].map((label) => checkOf(dialog, label))
    ).toEqual(["mixed", "checked", "unchecked", "unchecked"]);
    expect(barOf(dialog).getByText("2 locales · 11 fields")).toBeTruthy();
    const translate = barButton(dialog, "Translate Français and Español");
    expect(translate.textContent).toBe("Translate 2 locales");

    clickInclude(dialog, "Français");
    expect(barOf(dialog).getByText("2 locales · 16 fields")).toBeTruthy();
    clickInclude(dialog, "Français");

    expect(barButton(dialog, "Translate Español").textContent).toBe("Translate Español");
    expect(barOf(dialog).getByText("1 locale · 8 fields")).toBeTruthy();
  });

  it("labels a Translate that cannot act by the next step, beside the full sentence", async () => {
    const { repository } = show();
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const dialog = await loadedPanel();
    clickInclude(dialog, "Français");
    clickInclude(dialog, "Français");
    clickInclude(dialog, "Español");

    const translate = barButton(dialog, "Tick a locale");
    fireEvent.click(translate);

    expect(barOf(dialog).getByRole("status").textContent).toBe("Tick a locale to translate");
    expect(translate.getAttribute("aria-label")).toBeNull();
    expect(translate.textContent).toBe("Tick a locale");
    expect(translate.getAttribute("aria-disabled")).toBe("true");
    expect(translate.querySelector("svg")).not.toBeNull();
    expect(
      barOf(dialog).getByRole("button", {
        name: "Tick a locale",
        description: "Tick a locale to translate",
      })
    ).toBe(translate);
    expect(barOf(dialog).queryByRole("button", { name: "How a run works" })).toBeNull();
    expect(barOf(dialog).queryByText(/0 locales/u)).toBeNull();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("keeps an up-to-date Translate in its place, labelled so, with no Help", async () => {
    const current = tracked({});
    const { repository } = show({
      rules: world({ contents: { de: current, fr: current, es: current, nl: current } }),
    });
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const dialog = await loadedPanel();

    const translate = barButton(dialog, "Up to date");
    fireEvent.click(translate);

    expect(barOf(dialog).getByRole("status").textContent).toBe("Every locale is up to date");
    expect(translate.getAttribute("aria-disabled")).toBe("true");
    expect(translate.querySelector("svg")).not.toBeNull();
    expect(
      barOf(dialog).getByRole("button", {
        name: "Up to date",
        description: "Every locale is up to date",
      })
    ).toBe(translate);
    expect(barOf(dialog).queryByRole("button", { name: "How a run works" })).toBeNull();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("holds the run rules in one Help only when there is something to run", async () => {
    show();
    const dialog = await loadedPanel();

    expect(barOf(dialog).getAllByRole("button", { name: "How a run works" })).toHaveLength(1);
  });

  it.each<[string, SeededRun, string]>([
    ["queued", { status: "queued", locales: ["de"] }, "Queued: Deutsch"],
    ["running", { status: "running", locales: ["de"] }, "Translating Deutsch — 1 of 1 locale"],
  ])("holds the run rules in one Help while %s", async (_, run, line) => {
    show({ rules: seeded(run) });
    const dialog = await openPanel();
    await within(dialog).findByText(line);

    expect(barOf(dialog).getAllByRole("button", { name: "How a run works" })).toHaveLength(1);
  });

  it("claims no locale is up to date when the behind ones cannot join", async () => {
    const behind = tracked({ summary: "drifted" });
    show({
      rules: world({ contents: { de: behind, fr: behind, es: behind, nl: behind } }),
      abilities: { ...EVERY_ABILITY, staleness: false },
    });
    const dialog = await loadedPanel();

    expect(within(dialog).queryByText("Every locale is up to date")).toBeNull();
    expect(within(dialog).queryByRole("button", { name: /^Translate/u })).toBeNull();
  });

  it("names a queued run's locales and acts on all of them", async () => {
    show({ rules: seeded({ status: "queued", locales: ["fr", "es"] }) });
    const dialog = await openPanel();

    const line = await within(dialog).findByText("Queued: Français, Español");
    expect(line.getAttribute("role")).toBe("status");
    expect(barButton(dialog, "Run Français and Español now").textContent).toBe("Run now");
    expect(barButton(dialog, "Cancel the translation of Français and Español").textContent).toBe(
      "Cancel · 2"
    );
  });

  it("says which locale a run is translating and how far it is", async () => {
    show({ rules: seeded({ status: "running", locales: ["fr", "es"] }) });
    const dialog = await openPanel();

    expect(await within(dialog).findByText("Translating Français — 1 of 2 locales")).toBeTruthy();
    expect(barButton(dialog, /^Cancel the translation/u).textContent).toBe("Cancel · 2");
  });

  it("names the failed locale and retries the whole run once", async () => {
    const { repository } = show({ rules: seeded({ status: "failed", locales: ["fr", "es"] }) });
    const runNow = vi.spyOn(repository, "runNow");
    const dialog = await openPanel();

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toBe("Français failed");
    expect(
      rowOf(dialog, "Español").getByText("Skipped — the run stopped at Français")
    ).toBeTruthy();
    const retry = barButton(dialog, "Retry the translation of Français and Español");
    expect(retry.textContent).toBe("Retry all 2");

    fireEvent.click(retry);

    await waitFor(() => expect(runNow).toHaveBeenCalledTimes(1));
    expect(runNow).toHaveBeenCalledWith({ kind: "collection", collection: "pages", id: "1" });
  });

  it("warns that a new run beside a failed one leaves the failed locales untranslated", async () => {
    show({ rules: seeded({ status: "failed", locales: ["fr", "es"] }) });
    const dialog = await openPanel();
    await within(dialog).findByRole("alert");
    const warning =
      "Starting a new run replaces the failed one — Français and Español stay untranslated.";

    expect(
      barOf(dialog).queryByRole("button", { name: "Tick a locale", description: warning })
    ).toBeNull();
    clickInclude(dialog, "Deutsch");

    expect(
      barOf(dialog).getByRole("button", { name: "Translate Deutsch", description: warning })
    ).toBeTruthy();
    expect(barOf(dialog).getAllByRole("button", { description: warning })).toEqual([
      barOf(dialog).getByRole("button", { name: "Translate Deutsch" }),
    ]);
  });

  it("claims nothing about the other locales beside a failed run when none can join", async () => {
    show({
      rules: {
        ...SCENARIOS.empty,
        seed: () => ({
          contents: { de: tracked({}), nl: tracked({}) },
          run: { status: "failed", locales: ["fr", "es", "de", "nl"] },
        }),
      },
    });
    const dialog = await openPanel();

    await within(dialog).findByRole("alert");
    expect(within(dialog).queryByText("Every locale is up to date")).toBeNull();
    expect(within(dialog).queryByRole("button", { name: /^Translate/u })).toBeNull();
  });

  it("hides the controls the editor may not use", async () => {
    show({
      rules: seeded({ status: "queued", locales: ["de"] }),
      abilities: { ...EVERY_ABILITY, cancel: false, runNow: false },
    });
    const dialog = await openPanel();

    await within(dialog).findByText("Queued: Deutsch");
    expect(
      barOf(dialog)
        .queryAllByRole("button")
        .map((button) => button.getAttribute("aria-label"))
    ).toEqual(["How a run works"]);
  });
});

describe("the rows while a run is live", () => {
  it("offer no checkbox, mute the rows outside the run, and open trees read-only", async () => {
    show({ rules: seeded({ status: "queued", locales: ["de"] }) });
    const dialog = await loadedPanel();

    expect(within(dialog).queryAllByRole("checkbox", { name: /^Include/u })).toEqual([]);
    expect(within(dialog).getByText("Français", { selector: "span" }).closest("li")).toHaveProperty(
      "dataset.muted",
      "true"
    );
    expect(
      within(dialog).getByText("Deutsch", { selector: "span" }).closest("li")?.dataset.muted
    ).toBe(undefined);
    fireEvent.click(within(dialog).getByRole("button", { name: "Show Français fields" }));
    expect(within(dialog).getByRole("checkbox", { name: "Summary" })).toHaveProperty(
      "disabled",
      true
    );
    expect(
      rowOf(dialog, "Français")
        .getByRole("button", { name: "More actions for Français" })
        .getAttribute("aria-disabled")
    ).toBe("true");
    expect(
      rowOf(dialog, "Deutsch")
        .getByRole("button", { name: "More actions for Deutsch" })
        .getAttribute("aria-disabled")
    ).toBe("true");
  });
});

describe("what a row says it will get", () => {
  it("counts the ticked fields of every row as its open tree does", async () => {
    show();
    const dialog = await loadedPanel();

    expect(rowOf(dialog, "Français").getByText("3 of 8 fields")).toBeTruthy();
    expect(rowOf(dialog, "Español").getByText("8 of 8 fields")).toBeTruthy();
    expect(rowOf(dialog, "Nederlands").getByText("0 of 8 fields")).toBeTruthy();
    expect(rowOf(dialog, "Deutsch").getByText("0 of 8 fields")).toBeTruthy();
    for (const label of ["Français", "Nederlands", "Deutsch"]) {
      fireEvent.click(within(dialog).getByRole("button", { name: `Show ${label} fields` }));
      const row = rowOf(dialog, label);
      expect(row.getByText(/of 8 fields/u, { selector: "p" }).textContent).toBe(
        row.getByText(/of 8 fields/u, { selector: "span" }).textContent
      );
    }
  });

  it("counts an edited pick, and the bar's total drops with it", async () => {
    show();
    const dialog = await loadedPanel();
    fireEvent.click(within(dialog).getByRole("button", { name: "Show Français fields" }));

    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Summary" }));

    expect(rowOf(dialog, "Français").getByText("2 of 8 fields", { selector: "span" })).toBeTruthy();
    expect(barOf(dialog).getByText("2 locales · 10 fields")).toBeTruthy();
  });
});

describe("a locale's checkbox and its fields", () => {
  it("ticks every field from mixed, unticks them all from checked, and follows the tree", async () => {
    show();
    const dialog = await loadedPanel();
    fireEvent.click(within(dialog).getByRole("button", { name: "Show Français fields" }));
    const summary = () => within(dialog).getByRole("checkbox", { name: "Summary" });

    clickInclude(dialog, "Français");
    expect(checkOf(dialog, "Français")).toBe("checked");
    expect(summary()).toHaveProperty("checked", true);
    fireEvent.click(summary());
    expect(checkOf(dialog, "Français")).toBe("mixed");
    fireEvent.click(summary());
    expect(checkOf(dialog, "Français")).toBe("checked");
    clickInclude(dialog, "Français");

    expect(checkOf(dialog, "Français")).toBe("unchecked");
    expect(summary()).toHaveProperty("checked", false);
    expect(rowOf(dialog, "Français").getByText("0 of 8 fields", { selector: "span" })).toBeTruthy();
  });

  it("joins an unchecked locale through one field, and forgets its pick once unticked", async () => {
    show();
    const dialog = await loadedPanel();
    fireEvent.click(within(dialog).getByRole("button", { name: "Show Nederlands fields" }));
    const box = (name: string) => within(dialog).getByRole("checkbox", { name });

    fireEvent.click(box("Summary"));
    expect(checkOf(dialog, "Nederlands")).toBe("mixed");
    clickInclude(dialog, "Nederlands");
    clickInclude(dialog, "Nederlands");
    expect(checkOf(dialog, "Nederlands")).toBe("unchecked");
    clickInclude(dialog, "Nederlands");

    expect(checkOf(dialog, "Nederlands")).toBe("checked");
    expect(
      [box("Title"), box("Summary")].map((each) => (each as HTMLInputElement).checked)
    ).toEqual([true, true]);
  });

  it("gives a locale that holds nothing a plain tick that never shows mixed", async () => {
    show();
    const dialog = await loadedPanel();
    const box = include(dialog, "Español") as HTMLInputElement;

    clickInclude(dialog, "Español");
    expect([box.checked, box.indeterminate]).toEqual([false, false]);
    expect(barButton(dialog, /^Translate/u).textContent).toBe("Translate Français");
    clickInclude(dialog, "Español");

    expect([box.checked, box.indeterminate]).toEqual([true, false]);
  });

  it("gives a tree with no fields a plain tick, unticked, that sends the whole document", async () => {
    const { repository } = show({ rules: world({ tree: [] }) });
    const enqueue = vi
      .spyOn(repository, "enqueueDocument")
      .mockResolvedValue({ success: true, queued: 1 });
    const dialog = await loadedPanel();

    expect(checkOf(dialog, "Nederlands")).toBe("unchecked");
    expect(rowOf(dialog, "Nederlands").getByText("Whole document")).toBeTruthy();
    clickInclude(dialog, "Nederlands");
    expect(checkOf(dialog, "Nederlands")).toBe("checked");
    fireEvent.click(barButton(dialog, /^Translate .*Nederlands$/u));

    await waitFor(() => expect(enqueue).toHaveBeenCalledTimes(1));
    expect(enqueue.mock.calls[0]?.[0].locale_scopes?.nl).toEqual({});
  });

  it("ticks and locks a whole missing row from one of its fields", async () => {
    show({ rules: world({ rows: { nl: { unlinkedLists: [], missingRows: ["sections.b1"] } } }) });
    const dialog = await loadedPanel();
    fireEvent.click(within(dialog).getByRole("button", { name: "Show Nederlands fields" }));

    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Heading" }));

    const lead = within(dialog).getByRole("checkbox", { name: "Lead" });
    expect([(lead as HTMLInputElement).checked, (lead as HTMLInputElement).disabled]).toEqual([
      true,
      true,
    ]);
    expect(checkOf(dialog, "Nederlands")).toBe("mixed");
    expect(
      rowOf(dialog, "Nederlands").getByText("2 of 8 fields", { selector: "span" })
    ).toBeTruthy();
  });
});

describe("a behind locale whose changed fields reach a list without links", () => {
  const SIDEBAR = { address: "sidebar", sourceRows: 2, targetRows: 3 };
  const listWorld = () => {
    return world({
      contents: { ...CONTENTS, fr: tracked({ "sidebar.s1.text": "drifted" }) },
      rows: { fr: { unlinkedLists: [SIDEBAR], missingRows: [] } },
    });
  };

  it("waits for the answer, then sends it beside the stale rule, or with every field and no filter", async () => {
    const { repository } = show({ rules: listWorld() });
    const enqueue = vi
      .spyOn(repository, "enqueueDocument")
      .mockResolvedValue({ success: true, queued: 2 });
    const dialog = await loadedPanel();
    clickInclude(dialog, "Español");
    const translate = barButton(dialog, "Answer for Français");
    const unanswered = "Choose what to do with the blocks that don't match in Français.";

    fireEvent.click(translate);
    expect(barOf(dialog).getByRole("status").textContent).toBe(unanswered);
    expect(barOf(dialog).queryByText(/\d locales? /u)).toBeNull();
    expect(barOf(dialog).queryByRole("button", { name: "How a run works" })).toBeNull();
    expect(translate.getAttribute("aria-disabled")).toBe("true");
    expect(translate.querySelector("svg")).not.toBeNull();
    expect(barOf(dialog).getByRole("button", { description: unanswered })).toBe(translate);
    expect(enqueue).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Show Français fields" }));
    fireEvent.click(within(dialog).getByRole("radio", { name: "Replace them" }));
    fireEvent.click(barButton(dialog, /^Translate/u));
    await waitFor(() => expect(enqueue).toHaveBeenCalledTimes(1));
    clickInclude(dialog, "Français");
    fireEvent.click(within(dialog).getByRole("radio", { name: "Add after them" }));
    fireEvent.click(barButton(dialog, /^Translate/u));
    await waitFor(() => expect(enqueue).toHaveBeenCalledTimes(2));

    const bodies = enqueue.mock.calls.map(([body]) => body);
    expect(bodies.map((body) => body.locale_scopes?.fr)).toEqual([
      { filters: [{ kind: "rule", name: "stale" }], unlinked_list_answers: { sidebar: "replace" } },
      { unlinked_list_answers: { sidebar: "append" } },
    ]);
    for (const body of bodies) {
      expect(EnqueueDocumentInputSchema.safeParse(body).success).toBe(true);
    }
  });
});

describe("the editor's choices", () => {
  it("keep a pick when its tree closes and opens again", async () => {
    show();
    const dialog = await loadedPanel();
    const toggle = () => {
      fireEvent.click(
        within(dialog).getByRole("button", { name: /^(Show|Hide) Français fields$/u })
      );
    };
    toggle();
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Summary" }));

    toggle();
    toggle();

    expect(within(dialog).getByRole("checkbox", { name: "Summary" })).toHaveProperty(
      "checked",
      false
    );
    expect(rowOf(dialog, "Français").getByText("2 of 8 fields", { selector: "span" })).toBeTruthy();
  });

  it("return to the defaults when a run starts elsewhere, with an open tree still open", async () => {
    const { repository, rerender } = show();
    const dialog = await loadedPanel();
    clickInclude(dialog, "Español");
    fireEvent.click(within(dialog).getByRole("button", { name: "Show Nederlands fields" }));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Summary" }));
    await repository.enqueueDocument({
      target_lng: ["de"],
      collection_slug: "pages",
      collection_id: ["1"],
    });
    const readAgain = async (time: number, line: RegExp) => {
      saved.time = time;
      rerender();
      await within(dialog).findByText(line);
    };

    await readAgain(1, /^Queued: Deutsch$/u);
    await readAgain(2, /^Translating Deutsch/u);
    await readAgain(3, /^\d+ locales? · \d+ fields?$/u);

    expect([checkOf(dialog, "Español"), checkOf(dialog, "Nederlands")]).toEqual([
      "checked",
      "unchecked",
    ]);
    expect(rowOf(dialog, "Nederlands").getByText("0 of 8 fields", { selector: "p" })).toBeTruthy();
  });
});

describe("the editor's choices after a start", () => {
  it("return to the defaults even when no read ever shows the run live", async () => {
    const { repository } = show();
    vi.spyOn(repository, "enqueueDocument").mockResolvedValue({ success: true, queued: 3 });
    const dialog = await loadedPanel();
    clickInclude(dialog, "Nederlands");
    clickInclude(dialog, "Español");

    fireEvent.click(barButton(dialog, "Translate Français and Nederlands"));

    await waitFor(() => expect(checkOf(dialog, "Nederlands")).toBe("unchecked"));
    expect(checkOf(dialog, "Español")).toBe("checked");
  });
});

describe("a command waiting for the server", () => {
  it("shows its word on the pressed button and holds every other control", async () => {
    const { repository } = show();
    let answer: (() => void) | undefined;
    vi.spyOn(repository, "enqueueDocument").mockImplementation(async () => {
      await new Promise<void>((resolve) => {
        answer = resolve;
      });
      return { success: true, queued: 2 };
    });
    const dialog = await loadedPanel();

    fireEvent.click(barButton(dialog, "Translate Français and Español"));

    const pressed = await within(dialog).findByText("Starting…");
    expect(pressed.closest("button")?.getAttribute("aria-busy")).toBe("true");
    expect(pressed.closest("button")?.getAttribute("aria-disabled")).toBe("true");
    expect(include(dialog, "Français")).toHaveProperty("disabled", true);
    expect(
      rowOf(dialog, "Français")
        .getByRole("button", { name: "More actions for Français" })
        .getAttribute("aria-disabled")
    ).toBe("true");
    expect(barButton(dialog, "More ways to translate").getAttribute("aria-disabled")).toBe("true");
    await act(async () => answer?.());
  });

  it.each([
    [
      "busy",
      new ApiRequestError("busy", "Already translating: 1."),
      "Another translation of this document started first",
    ],
    [
      "refused",
      new ApiRequestError("rejected", "`locale_scopes` names xx.", { status: 400 }),
      "`locale_scopes` names xx.",
    ],
    [
      "unanswered",
      new ApiRequestError("timeout", "aborted"),
      "No answer from the server — showing what it now reports",
    ],
  ])("says what a %s start means and keeps the editor's choices", async (_, failure, said) => {
    const { repository } = show();
    vi.spyOn(repository, "enqueueDocument").mockRejectedValue(failure);
    const dialog = await loadedPanel();
    clickInclude(dialog, "Nederlands");
    clickInclude(dialog, "Español");

    fireEvent.click(barButton(dialog, "Translate Français and Nederlands"));

    expect((await barOf(dialog).findByRole("alert")).textContent).toBe(said);
    expect([
      checkOf(dialog, "Français"),
      checkOf(dialog, "Español"),
      checkOf(dialog, "Nederlands"),
    ]).toEqual(["mixed", "unchecked", "checked"]);
  });
});

describe("the bar without the translate right", () => {
  it("offers no checkbox and no Translate", async () => {
    show({ abilities: { ...EVERY_ABILITY, translate: false } });
    const dialog = await loadedPanel();

    expect(within(dialog).queryAllByRole("checkbox", { name: /^Include/u })).toEqual([]);
    expect(within(dialog).queryByRole("button", { name: /^Translate/u })).toBeNull();
  });

  it("offers a behind row no checkbox without the staleness ability", async () => {
    show({ abilities: { ...EVERY_ABILITY, staleness: false } });
    const dialog = await loadedPanel();

    expect(include(dialog, "Français")).toBeNull();
    expect(include(dialog, "Español")).not.toBeNull();
  });
});

const onlyTicked = async (dialog: HTMLElement, ...labels: string[]) => {
  clickInclude(dialog, "Français");
  clickInclude(dialog, "Français");
  clickInclude(dialog, "Español");
  for (const label of labels) clickInclude(dialog, label);
};

const openArrow = (dialog: HTMLElement) => {
  const arrow = barButton(dialog, "More ways to translate");
  arrow.focus();
  fireEvent.click(arrow);
  return arrow;
};

describe("the arrow beside Translate", () => {
  it("offers a rebuild of the one ticked locale, and counts several", async () => {
    show();
    const dialog = await loadedPanel();
    await onlyTicked(dialog, "Nederlands");

    const arrow = openArrow(dialog);
    expect(arrow.getAttribute("aria-haspopup")).not.toBeNull();
    expect(arrow.getAttribute("aria-expanded")).toBe("true");
    const items = await within(document.body).findAllByRole("button", { name: /^Rebuild/u });
    expect(items.map((item) => item.getAttribute("aria-label") ?? item.textContent)).toEqual([
      "Rebuild Nederlands from English…",
    ]);
    fireEvent.click(arrow);

    clickInclude(dialog, "Deutsch");
    openArrow(dialog);
    expect(
      await within(document.body).findByRole("button", { name: "Rebuild 2 locales from English…" })
    ).toBeTruthy();
  });

  it("stays operable when the main face cannot act on an unanswered locale", async () => {
    const SIDEBAR = { address: "sidebar", sourceRows: 2, targetRows: 3 };
    show({ rules: world({ rows: { nl: { unlinkedLists: [SIDEBAR], missingRows: [] } } }) });
    const dialog = await loadedPanel();
    await onlyTicked(dialog, "Nederlands");

    expect(barButton(dialog, "Answer for Nederlands").getAttribute("aria-disabled")).toBe("true");
    const arrow = openArrow(dialog);
    const item = await within(document.body).findByRole("button", {
      name: "Rebuild Nederlands from English…",
    });

    expect(arrow.getAttribute("aria-disabled")).toBeNull();
    expect(item.getAttribute("aria-disabled")).toBeNull();
  });

  it.each([
    ["nothing is ticked", () => world()],
    [
      "every locale is up to date",
      () => {
        const current = tracked({});
        return world({ contents: { de: current, fr: current, es: current, nl: current } });
      },
    ],
  ])("lists a greyed rebuild with its reason when %s", async (what, rules) => {
    show({ rules: rules() });
    const dialog = await loadedPanel();
    if (what === "nothing is ticked") await onlyTicked(dialog);

    openArrow(dialog);
    const item = await within(document.body).findByRole("button", {
      name: "Rebuild from English…",
    });
    fireEvent.click(item);

    expect(item.getAttribute("aria-disabled")).toBe("true");
    expect(within(item).getByText("Tick a locale to rebuild")).toBeTruthy();
    expect(within(document.body).queryByRole("alertdialog")).toBeNull();
  });

  it("never names the main face after a rebuild", async () => {
    show();
    const dialog = await loadedPanel();

    for (const button of barOf(dialog).getAllByRole("button")) {
      expect(button.getAttribute("aria-label") ?? button.textContent).not.toMatch(/Rebuild/u);
    }
  });
});

describe("the bar's line", () => {
  it("is one status line, with a hint only while its text is cut", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(100);
    const width = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(100);
    show();
    const dialog = await loadedPanel();
    expect(barOf(dialog).getAllByRole("status")).toHaveLength(1);
    await expectNoHint(barOf(dialog).getByRole("status"));

    width.mockReturnValue(400);
    clickInclude(dialog, "Español");

    const line = barOf(dialog).getByRole("status");
    expect(line.textContent).toBe("1 locale · 3 fields");
    expect(await hintOf(line)).toBe("1 locale · 3 fields");
    vi.restoreAllMocks();
  });
});

describe("a command's error", () => {
  it("is its own line above the state's, and the next command clears it", async () => {
    const { repository } = show();
    const enqueue = vi
      .spyOn(repository, "enqueueDocument")
      .mockRejectedValueOnce(new Error("The server said no"));
    const dialog = await loadedPanel();
    const status = barOf(dialog).getByRole("status");

    fireEvent.click(barButton(dialog, "Translate Français and Español"));

    const alert = await barOf(dialog).findByRole("alert");
    expect(alert.textContent).toBe("The server said no");
    expect(barOf(dialog).getByRole("status")).toBe(status);
    expect(alert.parentElement?.parentElement?.nextElementSibling).toBe(
      status.parentElement?.parentElement
    );

    enqueue.mockResolvedValueOnce({ success: true, queued: 0 });
    fireEvent.click(barButton(dialog, "Translate Français and Español"));
    await waitFor(() => expect(enqueue).toHaveBeenCalledTimes(2));
    expect((await barOf(dialog).findByRole("alert")).textContent).toBe(
      "The server queued nothing for this document."
    );
  });

  it("goes once another command starts, and the state's text returns", async () => {
    const { repository } = show();
    vi.spyOn(repository, "enqueueDocument").mockRejectedValueOnce(new Error("The server said no"));
    const dialog = await loadedPanel();

    fireEvent.click(barButton(dialog, "Translate Français and Español"));
    await barOf(dialog).findByRole("alert");
    clickInclude(dialog, "Español");
    fireEvent.click(barButton(dialog, "Translate Français"));

    await waitFor(() => expect(barOf(dialog).queryByRole("alert")).toBeNull());
  });
});

describe("focus after a run starts", () => {
  it("moves to the status line, which is not a tab stop and not a button", async () => {
    show();
    const dialog = await loadedPanel();
    await onlyTicked(dialog, "Nederlands");
    const translate = barButton(dialog, "Translate Nederlands");
    translate.focus();

    fireEvent.click(translate);

    await waitFor(() => expect(document.activeElement?.textContent).toBe("Queued: Nederlands"));
    expect(document.activeElement?.getAttribute("role")).toBe("status");
    expect(document.activeElement?.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement?.closest("button")).toBeNull();
  });

  it("stays on Translate when the start is refused", async () => {
    const { repository } = show();
    vi.spyOn(repository, "enqueueDocument").mockRejectedValue(new Error("The server said no"));
    const dialog = await loadedPanel();
    const translate = barButton(dialog, "Translate Français and Español");
    translate.focus();

    fireEvent.click(translate);
    await barOf(dialog).findByRole("alert");

    expect(document.activeElement).toBe(translate);
  });

  it("is not taken when the editor moved it elsewhere before the run showed", async () => {
    const { repository } = show();
    let answer: (() => void) | undefined;
    const enqueue = repository.enqueueDocument.bind(repository);
    vi.spyOn(repository, "enqueueDocument").mockImplementation(async (body) => {
      await new Promise<void>((resolve) => {
        answer = resolve;
      });
      return enqueue(body);
    });
    const dialog = await loadedPanel();
    await onlyTicked(dialog, "Nederlands");
    fireEvent.click(barButton(dialog, "Translate Nederlands"));
    const toggle = within(dialog).getByRole("button", { name: "Show Deutsch fields" });
    toggle.focus();

    await waitFor(() => expect(answer).toBeDefined());
    await act(async () => answer?.());
    await within(dialog).findByText("Queued: Nederlands");

    expect(document.activeElement).toBe(toggle);
  });
});

const refetchOnFocus = async () => {
  await act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
};

const runBar = (dialog: HTMLElement) => {
  return within(dialog).getByRole("region", { name: "Translation run" });
};

describe("focus when the bar's controls change under it", () => {
  it("moves from Cancel to the bar's line when the run finishes", async () => {
    show({ rules: seeded({ status: "queued", locales: ["de"] }) });
    const dialog = await openPanel();
    await within(dialog).findByText("Queued: Deutsch");
    barButton(dialog, /^Cancel the translation/u).focus();

    await refetchOnFocus();
    await within(dialog).findByText("Translating Deutsch — 1 of 1 locale");
    await refetchOnFocus();
    await waitFor(() =>
      expect(barOf(dialog).queryByRole("button", { name: /^Cancel/u })).toBeNull()
    );

    const active = document.activeElement;
    expect(active).not.toBe(document.body);
    expect(active?.getAttribute("role")).toBe("status");
    expect(active?.getAttribute("tabindex")).toBe("-1");
    expect(active?.closest("button")).toBeNull();
    expect(runBar(dialog).contains(active)).toBe(true);
  });

  it("moves from Cancel to the failure text when the run fails", async () => {
    show({ rules: { ...seeded({ status: "running", locales: ["de"] }), runsFail: true } });
    const dialog = await openPanel();
    await within(dialog).findByText("Translating Deutsch — 1 of 1 locale");
    barButton(dialog, /^Cancel the translation/u).focus();

    await refetchOnFocus();
    const failure = await barOf(dialog).findByRole("alert");

    expect(document.activeElement).toBe(failure);
    expect(failure.textContent).toBe("Deutsch failed");
    expect(failure.closest("button")).toBeNull();
    expect(failure.getAttribute("tabindex")).toBe("-1");
  });

  it("still moves to the bar's line when the window lost focus while the run went on", async () => {
    show({ rules: seeded({ status: "running", locales: ["de"] }) });
    const dialog = await openPanel();
    await within(dialog).findByText("Translating Deutsch — 1 of 1 locale");
    const cancel = barButton(dialog, /^Cancel the translation/u);
    cancel.focus();
    fireEvent.blur(cancel, { relatedTarget: null });

    await refetchOnFocus();
    await waitFor(() =>
      expect(barOf(dialog).queryByRole("button", { name: /^Cancel/u })).toBeNull()
    );

    expect(document.activeElement?.getAttribute("role")).toBe("status");
    expect(runBar(dialog).contains(document.activeElement)).toBe(true);
  });

  it("is not taken when the editor moved it elsewhere in the drawer", async () => {
    show({ rules: seeded({ status: "running", locales: ["de"] }) });
    const dialog = await openPanel();
    await within(dialog).findByText("Translating Deutsch — 1 of 1 locale");
    barButton(dialog, /^Cancel the translation/u).focus();
    const toggle = within(dialog).getByRole("button", { name: "Show Nederlands fields" });
    toggle.focus();

    await refetchOnFocus();
    await waitFor(() =>
      expect(barOf(dialog).queryByRole("button", { name: /^Cancel/u })).toBeNull()
    );

    expect(document.activeElement).toBe(toggle);
  });
});

describe("the live bar", () => {
  it.each<[string, SeededRun, string]>([
    ["queued", { status: "queued", locales: ["de"] }, "Queued: Deutsch"],
    ["running", { status: "running", locales: ["de"] }, "Translating Deutsch — 1 of 1 locale"],
  ])("offers no rebuild and no arrow while %s", async (_, run, line) => {
    show({ rules: seeded(run) });
    const dialog = await openPanel();
    await within(dialog).findByText(line);

    expect(barOf(dialog).queryByRole("button", { name: "More ways to translate" })).toBeNull();
    expect(barOf(dialog).queryByRole("button", { name: /Rebuild/u })).toBeNull();
  });

  it("says there is no news, in the bar and in the row, once an open panel reads a run gone quiet", async () => {
    const queuedAt = new Date(AT).getTime();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(queuedAt);
    const { rerender } = show({
      rules: seeded({ status: "queued", locales: ["de"], queuedAt: AT }),
    });
    const dialog = await openPanel();
    await within(dialog).findByText("Queued: Deutsch");

    vi.setSystemTime(queuedAt + SIX_MINUTES_MS);
    saved.time = 1;
    rerender();

    expect(await barOf(dialog).findByText(/^No news since .+: Deutsch$/u)).toBeTruthy();
    expect(await rowOf(dialog, "Deutsch").findByText(/^No news since/u)).toBeTruthy();
  });
});
