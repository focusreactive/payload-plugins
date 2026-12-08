// @vitest-environment jsdom
import { act, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SeededRun } from "../../../../entities/translation/__tests__/stub-world/model/index.js";
import { SCENARIOS } from "../../../../entities/translation/__tests__/stub-world/scenarios/index.js";
import { EnqueueDocumentInputSchema } from "../../../../../server/features/enqueue-translation/model.js";
import { ApiRequestError } from "../../../../shared/api/errors/ApiRequestError.js";
import {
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
} from "./panel.fixture.js";

const saved = vi.hoisted(() => ({ time: 0 }));

vi.mock("@payloadcms/ui", () => ({ useDocumentInfo: () => ({ lastUpdateTime: saved.time }) }));

afterEach(() => {
  cleanup();
  saved.time = 0;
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

  it("does nothing with nothing ticked, says why, and sums nothing", async () => {
    const { repository } = show();
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const dialog = await loadedPanel();
    clickInclude(dialog, "Français");
    clickInclude(dialog, "Français");
    clickInclude(dialog, "Español");

    const translate = barButton(dialog, /^Translate/u);
    fireEvent.click(translate);

    expect(translate.getAttribute("aria-disabled")).toBe("true");
    const reason = document.querySelector(`[id="${translate.getAttribute("aria-describedby")}"]`);
    expect(reason?.textContent).toBe("No locale is ticked.");
    expect(barOf(dialog).queryByText(/0 locales/u)).toBeNull();
    expect(barOf(dialog).queryByText("Every locale is up to date")).toBeNull();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("says every locale is up to date only when every row is, with nothing to sum", async () => {
    const current = tracked({});
    show({ rules: world({ contents: { de: current, fr: current, es: current, nl: current } }) });
    const dialog = await loadedPanel();

    expect(barOf(dialog).getByText("Every locale is up to date")).toBeTruthy();
    expect(barOf(dialog).queryByText(/0 locales/u)).toBeNull();
    expect(barButton(dialog, /^Translate/u).getAttribute("aria-disabled")).toBe("true");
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
    expect(alert.textContent).toBe("Français failed — The stub's scenario fails every run.");
    expect(
      rowOf(dialog, "Español").getByText("Skipped — the run stopped at Français")
    ).toBeTruthy();
    const retry = barButton(dialog, "Retry the translation of Français and Español");
    expect(retry.textContent).toBe("Retry · 2");

    fireEvent.click(retry);

    await waitFor(() => expect(runNow).toHaveBeenCalledTimes(1));
    expect(runNow).toHaveBeenCalledWith({ collection: "pages", id: "1" });
  });

  it("warns that a new run beside a failed one leaves the failed locales untranslated", async () => {
    show({ rules: seeded({ status: "failed", locales: ["fr", "es"] }) });
    const dialog = await openPanel();
    await within(dialog).findByRole("alert");
    const warning =
      "Starting a new run replaces the failed one — Français and Español stay untranslated.";

    expect(within(dialog).queryByText(warning)).toBeNull();
    clickInclude(dialog, "Deutsch");

    expect(barOf(dialog).getByText(warning)).toBeTruthy();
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
    expect(barOf(dialog).queryAllByRole("button")).toEqual([]);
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
      rowOf(dialog, "Français").getByRole("button", { name: "More actions for Français" })
    ).toHaveProperty("disabled", true);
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
    const translate = barButton(dialog, /^Translate/u);
    const reason = () => {
      return document.querySelector(`[id="${translate.getAttribute("aria-describedby")}"]`)
        ?.textContent;
    };

    expect(translate.getAttribute("aria-disabled")).toBe("true");
    expect(reason()).toBe("Choose what to do with the lists without links in Français.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Show Français fields" }));
    fireEvent.click(within(dialog).getByRole("radio", { name: "Replace the list Sidebar" }));
    fireEvent.click(barButton(dialog, /^Translate/u));
    await waitFor(() => expect(enqueue).toHaveBeenCalledTimes(1));
    clickInclude(dialog, "Français");
    fireEvent.click(within(dialog).getByRole("radio", { name: "Add beside Sidebar" }));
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
      rowOf(dialog, "Nederlands").getByRole("button", { name: "More actions for Nederlands" })
    ).toHaveProperty("disabled", true);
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
