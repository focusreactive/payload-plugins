// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import type { DefaultCellComponentProps } from "payload";
import { afterEach, describe, expect, it, vi } from "vitest";

import { hintOf } from "../../../../shared/ui/Hint/__tests__/hint.fixture";
import type {
  DocumentSeed,
  WorldRules,
} from "../../../../entities/translation/__tests__/stub-world/model/index";
import { SCENARIOS } from "../../../../entities/translation/__tests__/stub-world/scenarios/index";
import type { Abilities } from "../../../../../types/wire/TranslateKitConfig";
import { InMemoryBulkSelectionRepository } from "../../../../entities/bulk-selection/__tests__/InMemoryBulkSelectionRepository.fixture";
import { BulkSelectionProvider } from "../../../../entities/bulk-selection/index";
import { bulkSelectionKeys } from "../../../../entities/bulk-selection/queries/bulkSelectionKeys";
import { InMemoryTranslationRepository } from "../../../../entities/translation/__tests__/InMemoryTranslationRepository.fixture";
import { TranslationRepositoryProvider } from "../../../../entities/translation/index";
import { TranslateKitConfigProvider } from "../../../../shared/config/index";

const DRAWER = vi.hoisted(() => ({ context: {} as { isInDrawer?: boolean } }));
const LIST = vi.hoisted(() => ({
  data: {
    docs: [
      { id: 1, title: "Summer festival" },
      { id: 2, title: "Pricing" },
      { id: 3, title: "Careers" },
    ],
  },
  query: {},
}));

vi.mock("@payloadcms/ui", () => ({
  useListQuery: () => ({ collectionSlug: "pages", data: LIST.data, query: LIST.query }),
  useListDrawerContext: () => DRAWER.context,
  useConfig: () => ({ getEntityConfig: () => ({ slug: "pages", admin: { useAsTitle: "title" } }) }),
}));

const TranslationStatusCell = (await import("../TranslationStatusCell")).default;

const AT = "2026-11-01T09:00:00.000Z";
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const LOCALES = { source: "en", targets: ["de", "fr", "es"] };
const DOCUMENTS = ["1", "2", "3"].map((id) => ({
  kind: "collection" as const,
  collection: "pages",
  id,
}));
const ABILITIES: Abilities = {
  translate: true,
  cancel: true,
  runNow: true,
  staleness: true,
  translateField: true,
  listState: true,
};

const SEEDS: Record<string, DocumentSeed> = {
  "1": {
    contents: { de: { kind: "tracked", verdicts: {}, translatedAt: AT, sourceLocale: "en" } },
    run: null,
  },
  "2": { contents: { de: { kind: "filled" } }, run: { status: "queued", locales: ["fr", "es"] } },
  "3": { contents: {}, run: { status: "running", locales: ["de"] } },
};
const rules: WorldRules = {
  ...SCENARIOS.empty,
  seed: ({ id }) => SEEDS[id] ?? { contents: {}, run: null },
};

const letPendingQueriesSettle = () => new Promise((resolve) => setTimeout(resolve, 20));

function showCells(selected: string[] = [], abilities: Abilities = ABILITIES) {
  const repository = new InMemoryTranslationRepository(DOCUMENTS, LOCALES, rules);
  const getListState = vi.spyOn(repository, "getListState");
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const selection = new InMemoryBulkSelectionRepository("u1");
  selection.add(
    "pages",
    selected.map((id) => ({ id, title: null }))
  );
  const cells = () => (
    <TranslateKitConfigProvider
      config={{
        basePath: "/translator",
        maxDocumentsPerRequest: 500,
        abilities,
        rights: { translate: true, manageJobs: true },
        collections: {},
        globals: {},
      }}
    >
      <TranslationRepositoryProvider repository={repository}>
        <QueryClientProvider client={client}>
          <BulkSelectionProvider repository={selection} userId="u1">
            <table>
              <tbody>
                {LIST.data.docs.map((doc) => (
                  <tr key={doc.id} data-testid={`row-${doc.id}`}>
                    <td>
                      <TranslationStatusCell
                        {...({
                          rowData: doc,
                          collectionSlug: "pages",
                        } as unknown as DefaultCellComponentProps)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </BulkSelectionProvider>
        </QueryClientProvider>
      </TranslationRepositoryProvider>
    </TranslateKitConfigProvider>
  );
  render(cells());
  return { getListState, client };
}

const chipsOf = async (id: string) => {
  const row = within(screen.getByTestId(`row-${id}`));
  return (await row.findAllByRole("listitem")).map((chip) => chip.textContent);
};

afterEach(() => {
  cleanup();
  DRAWER.context = {};
  vi.useRealTimers();
});

describe("the translation status column", () => {
  it("asks nothing and shows nothing when the list-state route is not served", async () => {
    const { getListState } = showCells([], { ...ABILITIES, listState: false });

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(getListState).not.toHaveBeenCalled();
    expect(screen.queryAllByRole("listitem")).toEqual([]);
  });

  it("marks each locale of its own row", async () => {
    showCells();

    const [de, ...rest] = await chipsOf("1");
    expect(de).toMatch(/^de: translated .+ ago$/u);
    expect(rest).toEqual(["fr: not translated", "es: not translated"]);
    expect(await chipsOf("2")).toEqual(["de: translated", "fr: queued", "es: queued"]);
    expect(await chipsOf("3")).toEqual([
      "de: translating now",
      "fr: not translated",
      "es: not translated",
    ]);
  });

  it("draws a queued locale as a ring and a translating locale as a pulsing dot, keeping the hint", async () => {
    showCells();
    await chipsOf("2");
    await chipsOf("3");

    const queued = within(screen.getByTestId("row-2")).getAllByRole("listitem")[1] as HTMLElement;
    const translating = within(screen.getByTestId("row-3")).getAllByRole(
      "listitem"
    )[0] as HTMLElement;
    expect(queued.querySelector('[class*="ring-indicator"]')).not.toBeNull();
    expect(queued.querySelector("svg")).toBeNull();
    expect(await hintOf(queued.firstElementChild as HTMLElement)).toBe("fr — queued");
    expect(translating.querySelector('[class*="animated"]')).not.toBeNull();
    expect(translating.querySelector("svg")).toBeNull();
    expect(await hintOf(translating.firstElementChild as HTMLElement)).toBe("de — translating now");
  });

  it("counts the time since a translation as time passes, without being drawn again by its parent", async () => {
    const translatedAt = new Date(AT).getTime();
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(translatedAt + HOUR_MS);
    showCells();
    expect((await chipsOf("1"))[0]).toBe("de: translated 1 hour ago");

    act(() => {
      vi.advanceTimersByTime(2 * DAY_MS - HOUR_MS);
    });

    expect((await chipsOf("1"))[0]).toBe("de: translated 2 days ago");
  });

  it("reads the page once, whatever the number of cells", async () => {
    const { getListState } = showCells();
    await chipsOf("3");

    await waitFor(() => expect(getListState).toHaveBeenCalledTimes(1));
    expect(getListState).toHaveBeenCalledWith({ collection: "pages", ids: ["1", "2", "3"] });
  });

  it("marks a row that is in the bulk selection with the word Selected and a check, and no other row", async () => {
    showCells(["2"]);

    const row = within(screen.getByTestId("row-2"));
    expect(row.queryByText("Selected")).toBeNull();
    expect(await row.findByText("Selected")).not.toBeNull();
    expect(row.getByText("Selected").querySelector("svg")).not.toBeNull();
    expect(within(screen.getByTestId("row-1")).queryByText("Selected")).toBeNull();
  });

  it("loses the mark when the document leaves the selection", async () => {
    const { client } = showCells(["2"]);
    await within(screen.getByTestId("row-2")).findByText("Selected");

    act(() => client.setQueryData(bulkSelectionKeys.of("u1", "pages"), []));

    await waitFor(() =>
      expect(within(screen.getByTestId("row-2")).queryByText("Selected")).toBeNull()
    );
  });

  it("draws no mark in a relationship's list drawer, where a tick means relate", async () => {
    DRAWER.context = { isInDrawer: true };
    showCells(["2"]);

    await chipsOf("2");
    await letPendingQueriesSettle();

    expect(within(screen.getByTestId("row-2")).queryByText("Selected")).toBeNull();
  });
});
