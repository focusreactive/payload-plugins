// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  SeededRun,
  WorldRules,
} from "../../../../entities/translation/__tests__/stub-world/model/index.js";
import { SCENARIOS } from "../../../../entities/translation/__tests__/stub-world/scenarios/index.js";
import type {
  ContentState,
  LocaleRows,
} from "../../../../../types/wire/DocumentTranslationState.js";
import { InMemoryTranslationRepository } from "../../../../entities/translation/__tests__/InMemoryTranslationRepository.fixture.js";
import {
  CONTENTS,
  EVERY_ABILITY,
  barOf,
  openPanel,
  rowOf,
  seeded,
  show,
  tracked,
} from "./panel.fixture.js";

const saved = vi.hoisted(() => ({ time: 0 }));

vi.mock("@payloadcms/ui", () => ({ useDocumentInfo: () => ({ lastUpdateTime: saved.time }) }));

const BASE = { collection_slug: "pages", collection_id: ["1"] };
const STALE = { filters: [{ kind: "rule", name: "stale" }] };

const barTranslate = (dialog: HTMLElement) => {
  return barOf(dialog).getByRole("button", { name: /^Translate /u });
};

afterEach(() => {
  cleanup();
  saved.time = 0;
});

describe("the document panel", () => {
  it("shows one row per target locale, each in its own words", async () => {
    show();
    const dialog = await openPanel();
    await within(dialog).findByText("Deutsch", { selector: "span" });

    expect(rowOf(dialog, "Deutsch").getByText("Up to date")).toBeTruthy();
    expect(rowOf(dialog, "Français").getByText("1 Changed")).toBeTruthy();
    expect(rowOf(dialog, "Français").getByText("2 Empty")).toBeTruthy();
    expect(rowOf(dialog, "Español").getByText("Not translated")).toBeTruthy();
    expect(rowOf(dialog, "Nederlands").getByText("Written by hand")).toBeTruthy();
    expect(within(dialog).getByText("Saved as drafts", { exact: false })).toBeTruthy();
    expect(
      within(dialog).getByText("Auto-translates into Deutsch when English is published", {
        exact: false,
      })
    ).toBeTruthy();
  });

  it("names every auto-translate target by its label", async () => {
    show({ autoTranslate: { source: "en", targets: ["de", "fr"] } });
    const dialog = await openPanel();

    expect(
      await within(dialog).findByText(
        "Auto-translates into Deutsch · Français when English is published",
        { exact: false }
      )
    ).toBeTruthy();
  });

  it("says which locale a translation was made from when it is a former original", async () => {
    show({
      rules: {
        ...SCENARIOS.empty,
        seed: () => ({
          contents: { ...CONTENTS, de: { ...tracked({}), sourceLocale: "fr" } },
          run: null,
        }),
      },
    });
    const dialog = await openPanel();
    await within(dialog).findByText("Deutsch", { selector: "span" });

    expect(rowOf(dialog, "Deutsch").getByText("from Français — former original")).toBeTruthy();
    expect(rowOf(dialog, "Français").queryByText("former original", { exact: false })).toBeNull();
  });

  it("translates the ticked locales in one run, each with its own scope", async () => {
    const { repository } = show();
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const dialog = await openPanel();

    fireEvent.click(
      await within(dialog).findByRole("button", { name: "Translate Français and Español" })
    );

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith({
        ...BASE,
        target_lng: ["fr", "es"],
        locale_scopes: { fr: STALE, es: {} },
      })
    );
  });

  it("sends an edited tree's pick as that locale's leaves, the ones behind preselected", async () => {
    const { repository } = show();
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Français fields" }));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Summary" }));
    fireEvent.click(barOf(dialog).getByRole("button", { name: "Translate Français and Español" }));

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith({
        ...BASE,
        target_lng: ["fr", "es"],
        locale_scopes: {
          fr: {
            filters: [{ kind: "leaves", addresses: ["sections.b2.body", "meta.description"] }],
          },
          es: {},
        },
      })
    );
  });

  it("tags the fields of a behind locale with why each is ticked", async () => {
    show();
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Français fields" }));

    const summary = within(dialog).getByRole("checkbox", { name: "Summary" }).closest("li");
    if (!summary) throw new Error("no Summary item");
    expect(
      within(summary).getByRole("img", { name: "The source changed since the translation" })
    ).toBeTruthy();
    const tree = within(dialog).getByRole("checkbox", { name: "Summary" }).closest("ul");
    if (!tree) throw new Error("no tree");
    expect(
      within(tree).getAllByRole("img", { name: "The last translation came back empty" })
    ).toHaveLength(2);
  });

  it("opens the picker for a locale written by hand, with nothing ticked and no button", async () => {
    show();
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Nederlands fields" }));

    expect(within(dialog).getByRole("checkbox", { name: "Summary" })).toBeTruthy();
    expect(within(dialog).getByText("0 of 8 fields", { selector: "p" })).toBeTruthy();
    expect(rowOf(dialog, "Nederlands").queryByRole("button", { name: /^Translate/u })).toBeNull();
  });

  it("joins a locale written by hand to the run once a field is ticked in its tree", async () => {
    const { repository } = show();
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Nederlands fields" }));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Summary" }));
    fireEvent.click(barOf(dialog).getByRole("button", { name: /^Translate Français, Español/u }));

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          target_lng: ["fr", "es", "nl"],
          locale_scopes: expect.objectContaining({
            nl: { filters: [{ kind: "leaves", addresses: ["summary"] }] },
          }),
        })
      )
    );
  });

  it("shows an empty locale's tree without checkboxes or a button, to translate whole", async () => {
    show();
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Español fields" }));

    expect(within(dialog).getByText("The whole document, 8 fields")).toBeTruthy();
    expect(
      within(dialog)
        .queryAllByRole("checkbox")
        .filter((box) => !box.getAttribute("aria-label")?.startsWith("Include"))
    ).toEqual([]);
    expect(rowOf(dialog, "Español").queryByRole("button", { name: /^Translate/u })).toBeNull();
  });

  it("offers no start while a run is live, but the run's own controls on the bar", async () => {
    show({ rules: seeded({ status: "queued", locales: ["de"] }) });
    const dialog = await openPanel();

    const cancel = await within(dialog).findByRole("button", {
      name: "Cancel the translation of Deutsch",
    });
    expect(cancel.getAttribute("aria-disabled")).toBe("false");
    expect(within(dialog).queryByRole("checkbox", { name: /^Include/u })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: /^Translate/u })).toBeNull();
  });

  it("says on the bar which run is queued", async () => {
    show({ rules: seeded({ status: "queued", locales: ["de"] }) });
    const dialog = await openPanel();

    expect((await within(dialog).findByText(/^Queued: /u)).textContent).toBe("Queued: Deutsch");
    expect(within(dialog).queryByText("is under way", { exact: false })).toBeNull();
  });

  it("keeps an open tree to its count, with no button of its own and the row's menu once", async () => {
    show();
    const dialog = await openPanel();
    await within(dialog).findByText("Français", { selector: "span" });
    fireEvent.click(
      rowOf(dialog, "Français").getByRole("button", { name: "Show Français fields" })
    );

    const row = rowOf(dialog, "Français");
    expect(row.getByText("3 of 8 fields", { selector: "p" })).toBeTruthy();
    expect(row.queryByRole("button", { name: /^(Translate|Update)/u })).toBeNull();
    expect(row.getAllByRole("button", { name: "More actions for Français" })).toHaveLength(1);
  });

  it("lets a run in flight be cancelled, and offers nothing that would start another", async () => {
    show({ rules: seeded({ status: "running", locales: ["de"] }) });
    const dialog = await openPanel();

    await within(dialog).findByText(/^Translating Deutsch/u);
    const bar = barOf(dialog);
    expect(bar.getByRole("button", { name: "Cancel the translation of Deutsch" })).toBeTruthy();
    expect(
      bar.queryByRole("button", { name: /Run .* now/u }),
      "a second run against a document that already has one is refused on admission"
    ).toBeNull();
    expect(bar.queryByRole("button", { name: /^Retry/u })).toBeNull();
  });

  it("does not render Run now or Cancel where the server cannot perform them", async () => {
    show({
      rules: seeded({ status: "queued", locales: ["de"] }),
      abilities: { ...EVERY_ABILITY, cancel: false, runNow: false },
    });
    const dialog = await openPanel();

    await within(dialog).findByText("Queued");
    expect(within(dialog).queryByRole("button", { name: /Cancel/u })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: /Run now/u })).toBeNull();
  });

  it("reads the state again once Payload saves the document", async () => {
    const { repository, rerender } = show();
    await openPanel();
    const read = vi.spyOn(repository, "getDocumentState");

    saved.time = 1;
    rerender();

    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
  });

  it("says the status could not be read, with no run controls", async () => {
    show({ id: "missing" });
    const dialog = await openPanel();

    expect(
      await within(dialog).findByText("Couldn’t load the translation status", { exact: false })
    ).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(within(dialog).queryByRole("region", { name: "Translation run" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: /^Translate/u })).toBeNull();
  });
});

describe("the document panel — what the tags mean", () => {
  const LEGEND = "What the tags mean";
  const withContents = (
    contents: Record<string, ContentState>,
    run: SeededRun | null = null
  ): WorldRules => {
    return { ...SCENARIOS.empty, seed: () => ({ contents, run }) };
  };
  const headerOf = (dialog: HTMLElement) => {
    const header = within(dialog).getByRole("heading", { name: "Translations" }).parentElement;
    if (!header) throw new Error("no header");
    return header;
  };
  const loaded = async (dialog: HTMLElement) => {
    await within(dialog).findByText("Deutsch", { selector: "span" });
    return headerOf(dialog);
  };

  it("explains the tags once, in the header after the source, when a locale is behind", async () => {
    show();
    const header = await loaded(await openPanel());

    expect(header.textContent).toMatch(/From English.*Tags/u);
    fireEvent.click(within(header).getByRole("button", { name: LEGEND }));

    const legend = await screen.findByText("The source changed since the translation", {
      selector: "dd",
    });
    const entries = within(legend.closest("dl") ?? legend);
    expect(entries.getByText("The last translation came back empty")).toBeTruthy();
    expect(entries.getByText("Added after the translation, or was empty then")).toBeTruthy();
    expect(
      entries.getByText(
        "Not linked to the source — skipped until you choose. Tick the list to choose."
      )
    ).toBeTruthy();
    expect(entries.getAllByRole("img").map((tag) => tag.textContent)).toEqual([
      "Changed",
      "! Empty",
      "New",
      "? Not linked",
    ]);
  });

  it("explains the tags when no locale is behind but one has a list without links", async () => {
    show({
      rules: {
        ...SCENARIOS.empty,
        seed: () => ({
          contents: { de: tracked({}), fr: tracked({}), nl: { kind: "untracked" } },
          run: null,
          rows: {
            de: {
              unlinkedLists: [{ address: "sidebar", sourceRows: 2, targetRows: 3 }],
              missingRows: [],
            },
          },
        }),
      },
    });
    const header = await loaded(await openPanel());

    expect(within(header).getByText("Tags")).toBeTruthy();
    expect(within(header).getAllByRole("button", { name: LEGEND })).toHaveLength(1);
  });

  it("still explains the tags while another locale's run is live", async () => {
    show({ rules: seeded({ status: "queued", locales: ["de"] }) });
    const header = await loaded(await openPanel());

    expect(within(header).getByText("Tags")).toBeTruthy();
    expect(within(header).getAllByRole("button", { name: LEGEND })).toHaveLength(1);
  });

  it("explains nothing when no locale carries a tag", async () => {
    show({ rules: withContents({ de: tracked({}), fr: tracked({}), nl: { kind: "untracked" } }) });
    const dialog = await openPanel();
    const header = await loaded(dialog);

    expect(within(header).queryByText("Tags")).toBeNull();
    expect(within(dialog).queryByRole("button", { name: LEGEND })).toBeNull();
  });

  it("explains nothing when the only locale behind is being translated", async () => {
    show({ rules: seeded({ status: "queued", locales: ["fr"] }) });
    const dialog = await openPanel();
    const header = await loaded(dialog);

    expect(within(header).queryByText("Tags")).toBeNull();
    expect(within(dialog).queryByRole("button", { name: LEGEND })).toBeNull();
  });

  it("explains the tags once however many trees with tags are open", async () => {
    show({
      rules: withContents({
        de: tracked({ title: "drifted" }),
        fr: tracked({ summary: "unanswered" }),
      }),
    });
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Deutsch fields" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Show Français fields" }));

    expect(within(dialog).getAllByRole("checkbox", { name: "Title" })).toHaveLength(2);
    expect(within(dialog).getAllByRole("button", { name: LEGEND })).toHaveLength(1);
  });

  it("explains nothing while the state is still being read", async () => {
    const read = vi
      .spyOn(InMemoryTranslationRepository.prototype, "getDocumentState")
      .mockReturnValue(new Promise(() => {}));
    try {
      show();
      const dialog = await openPanel();

      expect(within(dialog).getByLabelText("Loading translations")).toBeTruthy();
      expect(within(headerOf(dialog)).queryByText("Tags")).toBeNull();
    } finally {
      read.mockRestore();
    }
  });

  it("explains nothing when the state could not be read", async () => {
    show({ id: "missing" });
    const dialog = await openPanel();
    await within(dialog).findByRole("button", { name: "Try again" });

    expect(within(headerOf(dialog)).queryByText("Tags")).toBeNull();
  });
});

describe("the document panel — lists with their own blocks in each locale", () => {
  const withRows = (rows: Record<string, LocaleRows>): WorldRules => {
    return {
      ...SCENARIOS.empty,
      seed: () => ({ contents: CONTENTS, run: null, rows }),
    };
  };

  const SIDEBAR_UNLINKED = { address: "sidebar", sourceRows: 2, targetRows: 3 };
  const NOT_LINKED_IN_ROW = /^1 list not linked to English — choose in the fields$/u;

  it("keeps a locale's status and what it will get when a list has no links, and tags the row", async () => {
    show({ rules: withRows({ fr: { unlinkedLists: [SIDEBAR_UNLINKED], missingRows: [] } }) });
    const dialog = await openPanel();
    await within(dialog).findByText("Français", { selector: "span" });

    const row = rowOf(dialog, "Français");
    expect(row.getByText("1 Changed")).toBeTruthy();
    expect(row.getByText("3 of 8 fields")).toBeTruthy();
    const tag = row.getByRole("img", { name: NOT_LINKED_IN_ROW });
    expect(tag.textContent).toBe("? Not linked");
    expect(tag.getAttribute("title")).toMatch(NOT_LINKED_IN_ROW);
    expect(row.queryByText("blocks without links", { exact: false })).toBeNull();
    expect(row.queryByText("Needs a decision", { exact: false })).toBeNull();
  });

  it("counts the lists without links on the row, and tags no row that has none", async () => {
    show({
      rules: withRows({
        fr: {
          unlinkedLists: [SIDEBAR_UNLINKED, { address: "sections", sourceRows: 2, targetRows: 1 }],
          missingRows: [],
        },
      }),
    });
    const dialog = await openPanel();
    await within(dialog).findByText("Français", { selector: "span" });

    expect(
      rowOf(dialog, "Français").getByRole("img", { name: /^2 lists not linked to English/u })
        .textContent
    ).toBe("? 2 lists not linked");
    expect(rowOf(dialog, "Deutsch").queryByText("Not linked", { exact: false })).toBeNull();
  });

  it("leaves a locale's own status alone when a list has no links", async () => {
    const statusesWith = async (rows: Record<string, LocaleRows>) => {
      show({ rules: withRows(rows) });
      const dialog = await openPanel();
      await within(dialog).findByText("Français", { selector: "span" });
      const statuses = {
        deutschUpToDate:
          rowOf(dialog, "Deutsch").queryByText("Up to date", { exact: false }) !== null,
        francaisDrift: rowOf(dialog, "Français")
          .getAllByRole("img")
          .map((tag) => tag.textContent)
          .filter((text) => !text?.includes("Not linked")),
        deutschTag:
          rowOf(dialog, "Deutsch").queryByRole("img", { name: /choose in the fields/u })
            ?.textContent ?? null,
      };
      cleanup();
      return statuses;
    };

    const without = await statusesWith({});
    const withLists = await statusesWith({
      de: { unlinkedLists: [SIDEBAR_UNLINKED], missingRows: [] },
      fr: { unlinkedLists: [SIDEBAR_UNLINKED], missingRows: [] },
    });

    expect(without.deutschTag).toBeNull();
    expect(withLists).toEqual({ ...without, deutschTag: "? Not linked" });
  });

  it("waits for an answer once a list without links is picked, then sends that list's answer", async () => {
    const { repository } = show({
      rules: withRows({
        nl: {
          unlinkedLists: [{ address: "sidebar", sourceRows: 2, targetRows: 3 }],
          missingRows: [],
        },
      }),
    });
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Nederlands fields" }));
    const [firstLine, secondLine] = within(dialog).getAllByRole("checkbox", { name: "Line" });
    fireEvent.click(firstLine!);
    expect(secondLine, "one field of a list with no links takes the whole list").toHaveProperty(
      "checked",
      true
    );
    expect(secondLine).toHaveProperty("disabled", true);

    const translate = barTranslate(dialog);
    expect(translate.getAttribute("aria-disabled")).toBe("true");

    const tag = within(dialog).getByRole("img", {
      name: "3 blocks not linked to English",
    });
    expect(tag.textContent).toBe("? 3 Not linked");
    expect(tag.getAttribute("title")).toBe(tag.getAttribute("aria-label"));
    expect(within(dialog).queryByText("blocks without links", { exact: false })).toBeNull();
    expect(within(dialog).queryByText("own Nederlands blocks", { exact: false })).toBeNull();
    fireEvent.click(within(dialog).getByRole("radio", { name: "Replace the list Sidebar" }));
    expect(
      within(dialog).getByText("These 3 blocks are replaced by 2 English blocks.")
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("radio", { name: "Add beside Sidebar" }));
    expect(within(dialog).getByText("2 English blocks are added after these 3.")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("radio", { name: "Replace the list Sidebar" }));
    expect(translate.getAttribute("aria-disabled")).toBe("false");
    fireEvent.click(translate);

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          locale_scopes: expect.objectContaining({
            nl: {
              filters: [{ kind: "leaves", addresses: ["sidebar.s1.text", "sidebar.s2.text"] }],
              unlinked_list_answers: { sidebar: "replace" },
            },
          }),
        })
      )
    );
  });

  it("asks nothing about a list without links that the pick does not reach", async () => {
    show({
      rules: withRows({
        nl: {
          unlinkedLists: [{ address: "sidebar", sourceRows: 2, targetRows: 3 }],
          missingRows: [],
        },
      }),
    });
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Nederlands fields" }));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Summary" }));

    expect(within(dialog).queryByRole("radio", { name: /Sidebar/u })).toBeNull();
    expect(barTranslate(dialog).getAttribute("aria-disabled")).toBe("false");
  });

  it("sends one field of a list with its own blocks alone when the blocks are linked", async () => {
    const { repository } = show({ rules: withRows({}) });
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Nederlands fields" }));
    const [firstLine, secondLine] = within(dialog).getAllByRole("checkbox", { name: "Line" });
    fireEvent.click(firstLine!);
    expect(secondLine).toHaveProperty("checked", false);
    fireEvent.click(barTranslate(dialog));

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          locale_scopes: expect.objectContaining({
            nl: { filters: [{ kind: "leaves", addresses: ["sidebar.s1.text"] }] },
          }),
        })
      )
    );
  });

  it("offers a rebuild in the row's menu, and rebuilds only once the editor confirms", async () => {
    const { repository } = show();
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const dialog = await openPanel();
    await within(dialog).findByText("Nederlands", { selector: "span" });

    fireEvent.click(
      rowOf(dialog, "Nederlands").getByRole("button", { name: "More actions for Nederlands" })
    );
    fireEvent.click(await screen.findByRole("button", { name: "Rebuild from English…" }));

    expect(
      rowOf(dialog, "Nederlands").getByText("blocks that exist only in Nederlands are removed", {
        exact: false,
      })
    ).toBeTruthy();
    expect(enqueue).not.toHaveBeenCalled();
    fireEvent.click(
      rowOf(dialog, "Nederlands").getByRole("button", { name: "Confirm: rebuild Nederlands" })
    );

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith({ ...BASE, target_lng: ["nl"], rebuild: true })
    );
  });

  it("offers keeping a behind locale's translation beside the rebuild", async () => {
    show();
    const dialog = await openPanel();
    await within(dialog).findByText("Français", { selector: "span" });
    const row = rowOf(dialog, "Français");

    fireEvent.click(row.getByRole("button", { name: "More actions for Français" }));
    expect(await screen.findByRole("button", { name: "Rebuild from English…" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Keep the current translation" })).toBeTruthy();
  });

  it.each([
    ["closed", false],
    ["open", true],
  ])("shows why keeping failed under the row, its tree %s", async (_, open) => {
    const { repository } = show();
    vi.spyOn(repository, "dismissStaleness").mockRejectedValue(new Error("No such document"));
    const dialog = await openPanel();
    await within(dialog).findByText("Français", { selector: "span" });
    if (open) {
      fireEvent.click(
        rowOf(dialog, "Français").getByRole("button", { name: "Show Français fields" })
      );
    }

    fireEvent.click(
      rowOf(dialog, "Français").getByRole("button", { name: "More actions for Français" })
    );
    fireEvent.click(await screen.findByRole("button", { name: "Keep the current translation" }));

    expect((await rowOf(dialog, "Français").findByRole("alert")).textContent).toBe(
      "No such document"
    );
  });

  it("keeps the translation from under an open tree when translating is not allowed", async () => {
    const { repository } = show({ abilities: { ...EVERY_ABILITY, translate: false } });
    const dismiss = vi.spyOn(repository, "dismissStaleness");
    const dialog = await openPanel();
    await within(dialog).findByText("Français", { selector: "span" });
    fireEvent.click(
      rowOf(dialog, "Français").getByRole("button", { name: "Show Français fields" })
    );

    fireEvent.click(
      rowOf(dialog, "Français").getByRole("button", { name: "More actions for Français" })
    );
    fireEvent.click(await screen.findByRole("button", { name: "Keep the current translation" }));

    await waitFor(() =>
      expect(dismiss).toHaveBeenCalledWith({
        collection_slug: "pages",
        collection_id: "1",
        target_lng: "fr",
      })
    );
  });

  it("offers no keeping under an open tree when staleness is not tracked", async () => {
    show({ abilities: { ...EVERY_ABILITY, staleness: false } });
    const dialog = await openPanel();
    await within(dialog).findByText("Français", { selector: "span" });
    fireEvent.click(
      rowOf(dialog, "Français").getByRole("button", { name: "Show Français fields" })
    );

    fireEvent.click(
      rowOf(dialog, "Français").getByRole("button", { name: "More actions for Français" })
    );

    expect(await screen.findByRole("button", { name: "Rebuild from English…" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Keep the current translation" })).toBeNull();
  });

  it("offers a locale that is up to date unticked, and a rebuild in its menu", async () => {
    show();
    const dialog = await openPanel();
    await within(dialog).findByText("Deutsch", { selector: "span" });
    const row = rowOf(dialog, "Deutsch");

    expect(row.queryByRole("button", { name: /Translate|Update/u })).toBeNull();
    expect((row.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
    fireEvent.click(row.getByRole("button", { name: "More actions for Deutsch" }));
    expect(await screen.findByRole("button", { name: "Rebuild from English…" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Keep the current translation" })).toBeNull();
  });

  it("adds a block the locale is missing whole: ticking one field ticks and locks the rest", async () => {
    const { repository } = show({
      rules: withRows({ fr: { unlinkedLists: [], missingRows: ["sections.b1"] } }),
    });
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Français fields" }));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Heading" }));

    const lead = within(dialog).getByRole("checkbox", { name: "Lead" }) as HTMLInputElement;
    expect(lead.checked).toBe(true);
    expect(lead.disabled).toBe(true);
    expect(within(dialog).getAllByText("added whole", { exact: false }).length).toBeGreaterThan(0);

    expect(rowOf(dialog, "Français").getByText("5 of 8 fields", { selector: "span" })).toBeTruthy();
    fireEvent.click(barTranslate(dialog));
    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          locale_scopes: expect.objectContaining({
            fr: {
              filters: [
                {
                  kind: "leaves",
                  addresses: [
                    "summary",
                    "sections.b1.heading",
                    "sections.b1.lead",
                    "sections.b2.body",
                    "meta.description",
                  ],
                },
              ],
            },
          }),
        })
      )
    );
  });

  it("no longer says a list with its own blocks in each locale is replaced", async () => {
    show();
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Français fields" }));

    expect(within(dialog).queryByText("replaced", { exact: false })).toBeNull();
  });
});
