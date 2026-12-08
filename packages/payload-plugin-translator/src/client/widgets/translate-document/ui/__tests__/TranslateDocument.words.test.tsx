// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DOCUMENT,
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

const FORBIDDEN = /\b(lists?|arrays?|links?|linked|source locales?)\b/iu;
const DRAFTS = "Saved as drafts — publish with Payload’s Publish.";

const everyWord = () => {
  const named = [...document.body.querySelectorAll("[aria-label],[title],[placeholder]")].flatMap(
    (node) => [
      node.getAttribute("aria-label") ?? "",
      node.getAttribute("title") ?? "",
      node.getAttribute("placeholder") ?? "",
    ]
  );
  return [document.body.textContent ?? "", ...named].join(" \n ");
};

const expectPlainWords = (state: string) => {
  const words = everyWord();
  expect(words.match(FORBIDDEN)?.[0], `${state}: ${words.slice(0, 2000)}`).toBeUndefined();
};

const UNMATCHED = world({
  rows: {
    nl: { unlinkedLists: [{ address: "sidebar", sourceRows: 2, targetRows: 3 }], missingRows: [] },
  },
});

afterEach(() => {
  cleanup();
  saved.time = 0;
  vi.restoreAllMocks();
});

describe("the drawer's words", () => {
  it("say nothing of lists, arrays, links or the source locale while picking and answering", async () => {
    show({ rules: UNMATCHED });
    const panel = await loadedPanel();
    expectPlainWords("idle");

    fireEvent.click(within(panel).getByRole("button", { name: "Show Nederlands fields" }));
    fireEvent.click(within(panel).getAllByRole("checkbox", { name: "Line" })[0]!);
    expect(within(panel).getByRole("radiogroup")).toBeTruthy();
    expect(within(panel).getByText(/choose what to do with the blocks/u)).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: "What the tags mean" }));
    expectPlainWords("picking with an unanswered field");

    fireEvent.click(
      within(panel).getByRole("radio", { name: "Replace them with the original's blocks" })
    );
    expectPlainWords("answered");
  });

  it("say nothing of them in the row menu, the arrow's menu, the rebuild dialog and a blocked rebuild", async () => {
    const { repository, rerender } = show();
    const panel = await loadedPanel();
    const include = (label: string) => {
      fireEvent.click(
        rowOf(panel, label).getByRole("checkbox", { name: `Include ${label} in the run` })
      );
    };
    fireEvent.click(
      rowOf(panel, "Français").getByRole("button", { name: "More actions for Français" })
    );
    await screen.findByRole("button", { name: "Keep the current translation" });
    expectPlainWords("row menu open");
    fireEvent.keyDown(document.activeElement ?? document, { key: "Escape" });

    include("Français");
    include("Français");
    include("Español");
    fireEvent.click(barOf(panel).getByRole("button", { name: "More ways to translate" }));
    await screen.findByText("Tick a locale to rebuild");
    expectPlainWords("arrow menu, item not operable");
    fireEvent.click(barOf(panel).getByRole("button", { name: "More ways to translate" }));

    include("Nederlands");
    fireEvent.click(barOf(panel).getByRole("button", { name: "More ways to translate" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Rebuild Nederlands from English…" })
    );
    await screen.findByRole("alertdialog");
    expectPlainWords("rebuild dialog open");

    await repository.enqueueDocument({
      collection_slug: "pages",
      collection_id: [DOCUMENT.id],
      target_lng: ["de"],
    });
    saved.time = 1;
    await act(async () => rerender());
    await waitFor(() =>
      expect(
        within(screen.getByRole("alertdialog")).getAllByText("Wait until the current run finishes.")
          .length
      ).toBeGreaterThan(0)
    );
    expectPlainWords("rebuild dialog, Rebuild blocked");
  });

  it("say nothing of them on a bar that is up to date or waits for an answer", async () => {
    const current = tracked({});
    show({ rules: world({ contents: { de: current, fr: current, es: current, nl: current } }) });
    const upToDate = await openPanel();
    await within(upToDate).findByRole("button", { name: "Up to date" });
    expectPlainWords("up to date");
    cleanup();

    show({ rules: UNMATCHED });
    const panel = await loadedPanel();
    fireEvent.click(
      rowOf(panel, "Nederlands").getByRole("checkbox", { name: "Include Nederlands in the run" })
    );
    await within(panel).findByRole("button", { name: "Answer for Nederlands" });
    expectPlainWords("unanswered");
  });

  it.each([
    ["queued", { status: "queued", locales: ["fr", "es"] }],
    ["running", { status: "running", locales: ["fr", "es"] }],
    ["failed", { status: "failed", locales: ["fr", "es"] }],
  ] as const)("say nothing of them while a run is %s", async (_, run) => {
    show({ rules: seeded(run) });
    await openPanel();
    await screen.findByRole("region", { name: "Translation run" });
    await waitFor(() => expect(screen.queryByText("Reading the translations…")).toBeNull());
    expectPlainWords(run.status);
  });
});

describe("the run bar and the footer", () => {
  it("keep the drafts note in the footer and the run rules in a Help after the line", async () => {
    show();
    const panel = await loadedPanel();
    const bar = barOf(panel);

    expect(within(panel).getByText(DRAFTS).closest("footer")).toBeTruthy();
    expect(bar.queryByText(DRAFTS)).toBeNull();
    fireEvent.click(bar.getByRole("button", { name: "How a run works" }));
    expect(await screen.findByText(/only what changed since the last translation/u)).toBeTruthy();
  });

  it("keeps the translate icon on the panel's Translate and says the next step on the line", async () => {
    show();
    const panel = await loadedPanel();
    const bar = barOf(panel);
    const include = (label: string) => {
      fireEvent.click(
        rowOf(panel, label).getByRole("checkbox", { name: `Include ${label} in the run` })
      );
    };
    include("Français");
    include("Français");
    include("Español");
    const translate = bar.getByRole("button", { name: "Tick a locale" });

    expect(translate.getAttribute("aria-disabled")).toBe("true");
    expect(translate.querySelector("svg")).not.toBeNull();
    expect(bar.getByRole("status").textContent).toBe("Tick a locale to translate");
    expect(bar.queryByRole("button", { name: /Why|How a run works/u })).toBeNull();
    expectPlainWords("nothing ticked");
  });

  it("keeps the translate icon on the header trigger", async () => {
    show();

    const trigger = await screen.findByRole("button", { name: /Open translations/u });

    expect(trigger.querySelector("svg")).not.toBeNull();
  });
});
