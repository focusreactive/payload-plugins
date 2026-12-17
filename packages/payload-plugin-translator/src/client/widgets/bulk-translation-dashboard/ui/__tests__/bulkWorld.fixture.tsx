import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { vi } from "vitest";

import type { Abilities } from "../../../../../types/wire/TranslateKitConfig";
import { InMemoryBulkSelectionRepository } from "../../../../entities/bulk-selection/__tests__/InMemoryBulkSelectionRepository.fixture";
import {
  BulkSelectionProvider,
  type SelectionEntry,
} from "../../../../entities/bulk-selection/index";
import { InMemoryCollectionDocumentsRepository } from "../../../../entities/collection-documents/__tests__/InMemoryCollectionDocumentsRepository.fixture";
import { CollectionDocumentsProvider } from "../../../../entities/collection-documents/index";
import type {
  DocumentSeed,
  WorldRules,
} from "../../../../entities/translation/__tests__/stub-world/model/index";
import { SCENARIOS } from "../../../../entities/translation/__tests__/stub-world/scenarios/index";
import { InMemoryTranslationRepository } from "../../../../entities/translation/__tests__/InMemoryTranslationRepository.fixture";
import { TranslationRepositoryProvider } from "../../../../entities/translation/index";
import { TranslateKitConfigProvider } from "../../../../shared/config/index";

export const LOCALES = { source: "en", targets: ["de", "fr", "es"] };
export const CHOICES = [
  { code: "en", label: "English" },
  { code: "de", label: "Deutsch" },
  { code: "fr", label: "Français" },
  { code: "es", label: "Español" },
];
export const LABELS = { singular: "Page", plural: "Pages" };
export const DOCUMENTS = ["1", "2", "3"].map((id) => ({
  kind: "collection" as const,
  collection: "pages",
  id,
}));
export const TITLES: Readonly<Record<string, string>> = {
  "1": "Summer festival",
  "2": "Pricing",
  "3": "Contact",
};
export const EVERY_ABILITY: Abilities = {
  translate: true,
  cancel: true,
  runNow: true,
  staleness: true,
  translateField: true,
  listState: true,
};
export const QUEUED: DocumentSeed = { contents: {}, run: { status: "queued", locales: ["de"] } };

const rulesOf = (
  seeds: Readonly<Record<string, DocumentSeed>>,
  retryServed: boolean,
  holdsRuns: boolean
): WorldRules => ({
  ...SCENARIOS.empty,
  holdsRuns,
  servesCancelAndRunNow: retryServed,
  seed: ({ id }) => seeds[id] ?? { contents: {}, run: null },
});

function freezeFirstListRead(repository: InMemoryTranslationRepository): void {
  const read = repository.getListState.bind(repository);
  let first: ReturnType<typeof read> | undefined;
  vi.spyOn(repository, "getListState").mockImplementation((request) => {
    first ??= read(request);
    return first;
  });
}

export const entriesOf = (ids: readonly string[]): SelectionEntry[] =>
  ids.map((id) => ({ id, title: TITLES[id] ?? null }));

export type BulkWorld = {
  stored?: readonly SelectionEntry[];
  abilities?: Abilities;
  documents?: typeof DOCUMENTS;
  seeds?: Readonly<Record<string, DocumentSeed>>;
  frozenList?: boolean;
  viewIds?: readonly string[];
  most?: number;
  retryServed?: boolean;
  holdsRuns?: boolean;
  selection?: InMemoryBulkSelectionRepository;
};

export function renderBulkWorld(world: BulkWorld, panel: ReactElement) {
  const {
    stored = [],
    abilities = EVERY_ABILITY,
    documents = DOCUMENTS,
    seeds = {},
    frozenList = false,
    viewIds = documents.map(({ id }) => id),
    most = 500,
    retryServed = true,
    holdsRuns = false,
  } = world;
  const repository = new InMemoryTranslationRepository(
    documents,
    LOCALES,
    rulesOf(seeds, retryServed, holdsRuns)
  );
  if (frozenList) freezeFirstListRead(repository);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = new InMemoryCollectionDocumentsRepository(
    { pages: viewIds.map((id) => ({ id, title: TITLES[id] ?? `Document ${id}` })) },
    most
  );
  const selection = world.selection ?? new InMemoryBulkSelectionRepository("u1");
  if (stored.length > 0) selection.add("pages", stored);
  const wrap = (content: ReactElement) => (
    <TranslateKitConfigProvider
      config={{
        basePath: "/translator",
        maxDocumentsPerRequest: most,
        abilities,
        rights: { translate: true, manageJobs: true },
        collections: { pages: { autoTranslate: null } },
        globals: {},
      }}
    >
      <TranslationRepositoryProvider repository={repository}>
        <CollectionDocumentsProvider repository={view}>
          <QueryClientProvider client={client}>
            <BulkSelectionProvider repository={selection} userId="u1">
              {content}
            </BulkSelectionProvider>
          </QueryClientProvider>
        </CollectionDocumentsProvider>
      </TranslationRepositoryProvider>
    </TranslateKitConfigProvider>
  );
  const rendered = render(wrap(panel));
  return {
    repository,
    client,
    view,
    selection,
    enqueue: vi.spyOn(repository, "enqueueList"),
    rerender: (content: ReactElement) => rendered.rerender(wrap(content)),
  };
}
