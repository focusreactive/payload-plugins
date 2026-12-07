// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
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
import type { Abilities } from "../../../../../types/wire/TranslateKitConfig.js";
import { InMemoryTranslationRepository } from "../../../../entities/translation/__tests__/InMemoryTranslationRepository.fixture.js";
import { TranslationRepositoryProvider } from "../../../../entities/translation/index.js";
import { TranslateKitConfigProvider } from "../../../../shared/config/index.js";

const saved = vi.hoisted(() => ({ time: 0 }));

vi.mock("@payloadcms/ui", () => ({ useDocumentInfo: () => ({ lastUpdateTime: saved.time }) }));

const TranslateDocument = (await import("../TranslateDocument.js")).default;

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
);

const AT = "2026-11-01T09:00:00.000Z";
const LOCALES = { source: "en", targets: ["de", "fr", "es", "nl"] };
const CHOICES = [
  { code: "en", label: "English" },
  { code: "de", label: "Deutsch" },
  { code: "fr", label: "Français" },
  { code: "es", label: "Español" },
  { code: "nl", label: "Nederlands" },
];
const DOCUMENT = { collection: "pages", id: "1" };
const EVERY_ABILITY: Abilities = {
  translate: true,
  cancel: true,
  runNow: true,
  staleness: true,
  translateField: true,
};

const LEAVES = [
  "title",
  "summary",
  "sections.b1.heading",
  "sections.b1.lead",
  "sections.b2.body",
  "sidebar.s1.text",
  "sidebar.s2.text",
  "meta.description",
];
const tracked = (overrides: Record<string, "drifted" | "unanswered">): ContentState => {
  return {
    kind: "tracked",
    verdicts: { ...Object.fromEntries(LEAVES.map((leaf) => [leaf, "current"])), ...overrides },
    translatedAt: AT,
    sourceLocale: "en",
  };
};

const CONTENTS: Record<string, ContentState> = {
  de: tracked({}),
  fr: tracked({
    summary: "drifted",
    "sections.b2.body": "unanswered",
    "meta.description": "unanswered",
  }),
  nl: { kind: "untracked" },
};

const seeded = (run: SeededRun | null = null): WorldRules => {
  return {
    ...SCENARIOS.empty,
    seed: () => ({ contents: CONTENTS, run }),
  };
};

function show({
  rules = seeded(),
  autoTranslate = { source: "en", targets: ["de"] },
  abilities = EVERY_ABILITY,
  id = DOCUMENT.id,
}: {
  rules?: WorldRules;
  abilities?: Abilities;
  id?: string;
  autoTranslate?: { source: string; targets: string[] } | null;
} = {}) {
  const repository = new InMemoryTranslationRepository([DOCUMENT], LOCALES, rules);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = (): ReactNode => {
    return (
      <TranslateKitConfigProvider
        config={{
          basePath: "/translator",
          abilities,
          collections: { pages: { autoTranslate } },
        }}
      >
        <TranslationRepositoryProvider repository={repository}>
          <QueryClientProvider client={client}>
            <TranslateDocument collection={DOCUMENT.collection} id={id} locales={CHOICES} />
          </QueryClientProvider>
        </TranslationRepositoryProvider>
      </TranslateKitConfigProvider>
    );
  };
  const view = render(tree());
  return { repository, rerender: () => view.rerender(tree()) };
}

async function openPanel() {
  fireEvent.click(await screen.findByRole("button", { name: /Open translations/u }));
  return screen.findByRole("dialog");
}

const rowOf = (dialog: HTMLElement, label: string) => {
  const row = within(dialog).getByText(label, { selector: "span" }).closest("li");
  if (!row) throw new Error(`no row for ${label}`);
  return within(row);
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
      within(dialog).getByText("Auto-translates into de when English is published", {
        exact: false,
      })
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

  it("translates an empty locale whole, from the original", async () => {
    const { repository } = show();
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Translate Español" }));

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith({
        target_lng: ["es"],
        collection_slug: "pages",
        collection_id: ["1"],
      })
    );
  });

  it("translates the fields picked in a tracked locale's tree, the ones behind preselected", async () => {
    const { repository } = show();
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Français fields" }));
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Translate 3 fields into Français" })
    );

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith({
        target_lng: ["fr"],
        collection_slug: "pages",
        collection_id: ["1"],
        filters: [
          { kind: "leaves", addresses: ["summary", "sections.b2.body", "meta.description"] },
        ],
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

  it("opens the picker for a locale written by hand, with nothing ticked", async () => {
    show();
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Nederlands fields" }));

    expect(within(dialog).getAllByRole("checkbox").length).toBeGreaterThan(0);
    expect(within(dialog).getByText("0 of 8 fields")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: /Translate 0 fields/u })).toBeTruthy();
  });

  it("translates only the fields ticked in a locale written by hand", async () => {
    const { repository } = show();
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Nederlands fields" }));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Summary" }));
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Translate 1 fields into Nederlands" })
    );

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
          target_lng: ["nl"],
          filters: [{ kind: "leaves", addresses: ["summary"] }],
        })
      )
    );
  });

  it("shows an empty locale's tree without checkboxes, to translate whole", async () => {
    show();
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Español fields" }));

    expect(within(dialog).getByText("The whole document, 8 fields")).toBeTruthy();
    expect(within(dialog).queryAllByRole("checkbox")).toEqual([]);
    expect(
      within(dialog).getByRole("button", { name: "Translate all 8 fields into Español" })
    ).toBeTruthy();
  });

  it("blocks every start while a run is live, but not the run's own controls", async () => {
    show({ rules: seeded({ status: "queued", locales: ["de"] }) });
    const dialog = await openPanel();

    const cancel = await within(dialog).findByRole("button", { name: "Cancel the run for de" });
    expect(cancel).toHaveProperty("disabled", false);
    expect(within(dialog).getByRole("button", { name: "Translate Español" })).toHaveProperty(
      "disabled",
      true
    );
    expect(within(dialog).getByRole("button", { name: "Translate all" })).toHaveProperty(
      "disabled",
      true
    );
  });

  it("says which run every start waits on", async () => {
    show({ rules: seeded({ status: "queued", locales: ["de"] }) });
    const dialog = await openPanel();

    expect(
      (await within(dialog).findByRole("status")).textContent?.startsWith(
        "A translation of Deutsch is under way"
      )
    ).toBe(true);
  });

  it("names no waiting run while nothing is in flight", async () => {
    show();
    const dialog = await openPanel();
    await within(dialog).findByText("Deutsch", { selector: "span" });

    expect(within(dialog).queryByRole("status")).toBeNull();
  });

  it("translates an open locale from under its tree only, the arrow moved along", async () => {
    show();
    const dialog = await openPanel();
    await within(dialog).findByText("Français", { selector: "span" });
    fireEvent.click(
      rowOf(dialog, "Français").getByRole("button", { name: "Show Français fields" })
    );

    const row = rowOf(dialog, "Français");
    expect(row.queryByRole("button", { name: "Update Français" })).toBeNull();
    expect(row.getAllByRole("button", { name: "Other ways to translate Français" })).toHaveLength(
      1
    );
    expect(row.getByRole("button", { name: /^Translate \d+ fields into Français$/u })).toBeTruthy();
  });

  it("lets a run in flight be cancelled, and offers nothing that would start another", async () => {
    show({ rules: seeded({ status: "running", locales: ["de"] }) });
    const dialog = await openPanel();

    const cancel = await within(dialog).findByRole("button", { name: "Cancel the run for de" });

    expect(cancel).toHaveProperty("disabled", false);
    expect(
      within(dialog).queryByRole("button", { name: "Run now the run for de" }),
      "a second run against a document that already has one is refused on admission"
    ).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Retry the run for de" })).toBeNull();
  });

  it("shows a busy answer beside the control that met it", async () => {
    const { repository } = show();
    const dialog = await openPanel();
    const translate = await within(dialog).findByRole("button", { name: "Translate Español" });

    await repository.enqueueDocument({
      target_lng: "es",
      collection_slug: "pages",
      collection_id: ["1"],
    });
    fireEvent.click(translate);

    expect((await within(dialog).findByRole("alert")).textContent).toContain("Already translating");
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

  it("says the status could not be read, and still offers Translate all", async () => {
    show({ id: "missing" });
    const dialog = await openPanel();

    expect(
      await within(dialog).findByText("Couldn’t load the translation status", { exact: false })
    ).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Translate all" })).toHaveProperty(
      "disabled",
      false
    );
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
  const BASE = { target_lng: ["de"], collection_slug: "pages", collection_id: ["1"] };

  const SIDEBAR_UNLINKED = { address: "sidebar", sourceRows: 2, targetRows: 3 };
  const NOT_LINKED_IN_ROW = /^1 list not linked to English — choose in the fields$/u;

  it("keeps a locale's status and Update when a list has no links, and tags the row", async () => {
    show({ rules: withRows({ fr: { unlinkedLists: [SIDEBAR_UNLINKED], missingRows: [] } }) });
    const dialog = await openPanel();
    await within(dialog).findByText("Français", { selector: "span" });

    const row = rowOf(dialog, "Français");
    expect(row.getByText("1 Changed")).toBeTruthy();
    expect(row.getByRole("button", { name: "Update Français" })).toBeTruthy();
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

    const translate = within(dialog).getByRole("button", {
      name: "Translate 2 fields into Nederlands",
    }) as HTMLButtonElement;
    expect(translate.disabled).toBe(true);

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
    expect(translate.disabled).toBe(false);
    fireEvent.click(translate);

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith({
        target_lng: ["nl"],
        collection_slug: "pages",
        collection_id: ["1"],
        filters: [{ kind: "leaves", addresses: ["sidebar.s1.text", "sidebar.s2.text"] }],
        unlinked_list_answers: { sidebar: "replace" },
      })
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
    expect(
      (
        within(dialog).getByRole("button", {
          name: "Translate 1 fields into Nederlands",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(false);
  });

  it("sends one field of a list with its own blocks alone when the blocks are linked", async () => {
    const { repository } = show({ rules: withRows({}) });
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const dialog = await openPanel();

    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Nederlands fields" }));
    const [firstLine, secondLine] = within(dialog).getAllByRole("checkbox", { name: "Line" });
    fireEvent.click(firstLine!);
    expect(secondLine).toHaveProperty("checked", false);
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Translate 1 fields into Nederlands" })
    );

    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith({
        target_lng: ["nl"],
        collection_slug: "pages",
        collection_id: ["1"],
        filters: [{ kind: "leaves", addresses: ["sidebar.s1.text"] }],
      })
    );
  });

  it("offers a rebuild beside Translate, and rebuilds only once the editor confirms", async () => {
    const { repository } = show();
    const enqueue = vi.spyOn(repository, "enqueueDocument");
    const dialog = await openPanel();
    await within(dialog).findByText("Nederlands", { selector: "span" });

    fireEvent.click(
      rowOf(dialog, "Nederlands").getByRole("button", {
        name: "Other ways to translate Nederlands",
      })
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

  it("offers keeping a behind locale's translation beside the rebuild, behind its Update", async () => {
    show();
    const dialog = await openPanel();
    await within(dialog).findByText("Français", { selector: "span" });
    const row = rowOf(dialog, "Français");

    expect(row.getByRole("button", { name: "Update Français" })).toBeTruthy();
    fireEvent.click(row.getByRole("button", { name: "Other ways to translate Français" }));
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
      rowOf(dialog, "Français").getByRole("button", { name: "Other ways to translate Français" })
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
      rowOf(dialog, "Français").getByRole("button", { name: "Other ways to translate Français" })
    );

    expect(await screen.findByRole("button", { name: "Rebuild from English…" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Keep the current translation" })).toBeNull();
  });

  it("offers nothing on a locale that is up to date", async () => {
    show();
    const dialog = await openPanel();
    await within(dialog).findByText("Deutsch", { selector: "span" });
    const row = rowOf(dialog, "Deutsch");

    expect(
      row.queryByRole("button", { name: /Translate|Update|Other ways|More actions/u })
    ).toBeNull();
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

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Translate 5 fields into Français" })
    );
    await waitFor(() =>
      expect(enqueue).toHaveBeenCalledWith(
        expect.objectContaining({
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
