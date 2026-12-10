import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { vi } from "vitest";

import type {
  SeededRun,
  WorldRules,
} from "../../../../entities/translation/__tests__/stub-world/model/index.js";
import { SCENARIOS } from "../../../../entities/translation/__tests__/stub-world/scenarios/index.js";
import type {
  ContentState,
  LocaleRows,
  TreeNode,
} from "../../../../../types/wire/DocumentTranslationState.js";
import type { Abilities } from "../../../../../types/wire/TranslateKitConfig.js";
import { InMemoryTranslationRepository } from "../../../../entities/translation/__tests__/InMemoryTranslationRepository.fixture.js";
import {
  type LocaleChoice,
  TranslationRepositoryProvider,
} from "../../../../entities/translation/index.js";
import { TranslateKitConfigProvider } from "../../../../shared/config/index.js";
import TranslateDocument from "../TranslateDocument.js";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
);

export const AT = "2026-11-01T09:00:00.000Z";
const LOCALES = { source: "en", targets: ["de", "fr", "es", "nl"] };
const CHOICES: readonly LocaleChoice[] = [
  { code: "en", label: "English" },
  { code: "de", label: "Deutsch" },
  { code: "fr", label: "Français" },
  { code: "es", label: "Español" },
  { code: "nl", label: "Nederlands" },
];
export const DOCUMENT = { kind: "collection", collection: "pages", id: "1" } as const;
export const EVERY_ABILITY: Abilities = {
  translate: true,
  cancel: true,
  runNow: true,
  staleness: true,
  translateField: true,
  listState: true,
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

export const tracked = (overrides: Record<string, "drifted" | "unanswered">): ContentState => {
  return {
    kind: "tracked",
    verdicts: { ...Object.fromEntries(LEAVES.map((leaf) => [leaf, "current"])), ...overrides },
    translatedAt: AT,
    sourceLocale: "en",
  };
};

export const CONTENTS: Record<string, ContentState> = {
  de: tracked({}),
  fr: tracked({
    summary: "drifted",
    "sections.b2.body": "unanswered",
    "meta.description": "unanswered",
  }),
  nl: { kind: "untracked" },
};

type WorldSeed = {
  contents?: Record<string, ContentState>;
  rows?: Record<string, LocaleRows>;
  tree?: readonly TreeNode[];
  run?: SeededRun | null;
};

export const world = ({
  contents = CONTENTS,
  rows = {},
  tree = SCENARIOS.empty.fixture.tree,
  run = null,
}: WorldSeed = {}): WorldRules => {
  return {
    ...SCENARIOS.empty,
    fixture: { ...SCENARIOS.empty.fixture, tree },
    seed: () => ({ contents, run, rows }),
  };
};

export const seeded = (run: SeededRun | null = null): WorldRules => {
  return world({ run });
};

type Showing = {
  rules?: WorldRules;
  abilities?: Abilities;
  id?: string;
  autoTranslate?: { source: string; targets: string[] } | null;
  choices?: readonly LocaleChoice[];
};

export function show({
  rules = seeded(),
  autoTranslate = { source: "en", targets: ["de"] },
  abilities = EVERY_ABILITY,
  id = DOCUMENT.id,
  choices = CHOICES,
}: Showing = {}) {
  const repository = new InMemoryTranslationRepository([DOCUMENT], LOCALES, rules);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = (): ReactNode => {
    return (
      <TranslateKitConfigProvider
        config={{
          basePath: "/translator",
          maxDocumentsPerRequest: 500,
          abilities,
          rights: { translate: true, manageJobs: true },
          collections: { pages: { autoTranslate } },
          globals: {},
        }}
      >
        <TranslationRepositoryProvider repository={repository}>
          <QueryClientProvider client={client}>
            <TranslateDocument
              document={{ kind: "collection", collection: DOCUMENT.collection, id }}
              locales={choices}
            />
          </QueryClientProvider>
        </TranslationRepositoryProvider>
      </TranslateKitConfigProvider>
    );
  };
  const view = render(tree());
  return { repository, rerender: () => view.rerender(tree()) };
}

export async function openPanel() {
  fireEvent.click(await screen.findByRole("button", { name: /Open translations/u }));
  return screen.findByRole("dialog");
}

export async function loadedPanel() {
  const dialog = await openPanel();
  await within(dialog).findByText("Deutsch", { selector: "span" });
  return dialog;
}

export const rowOf = (dialog: HTMLElement, label: string) => {
  const row = within(dialog).getByText(label, { selector: "span" }).closest("li");
  if (!(row instanceof HTMLElement)) throw new TypeError(`no row for ${label}`);
  return within(row);
};

export const barOf = (dialog: HTMLElement) => {
  return within(within(dialog).getByRole("region", { name: "Translation run" }));
};
