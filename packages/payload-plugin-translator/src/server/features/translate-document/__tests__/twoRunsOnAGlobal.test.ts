import type { Payload } from "payload";
import { describe, expect, it, vi } from "vitest";

import { DEFAULT_LIST_POLICY } from "../../../../core/domain/row-pairing/index.js";
import type {
  TranslationInput,
  TranslationOutput,
  TranslationProvider,
} from "../../../../core/domain/translation-providers/index.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import type { TranslateDocumentInput } from "../TranslateDocument.types.js";
import { translateDocument } from "../translateDocument.js";

type Row = { id: string; label: string; translatorKitSource?: string };
type Store = { en: { nav: Row[] }; de: { nav: Row[] } };

const NAV_FIELDS = [
  { name: "label", type: "text", localized: true },
  { name: "translatorKitSource", type: "text" },
];
const FIELDS = [{ name: "nav", type: "array", localized: true, fields: NAV_FIELDS }];

const schemaMap = new Map([["global:header", FIELDS]]) as unknown as CollectionSchemaMap;

const world = () => {
  const store: Store = { en: { nav: [{ id: "a", label: "Home" }] }, de: { nav: [] } };
  const payload = {
    findGlobal: vi.fn(async ({ locale }: { locale: "en" | "de" }) =>
      structuredClone(store[locale])
    ),
    updateGlobal: vi.fn(async ({ locale, data }: { locale: "en" | "de"; data: Store["de"] }) => {
      store[locale] = structuredClone(data);
      return {};
    }),
    findByID: vi.fn(),
    update: vi.fn(),
    logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
    collections: {},
    globals: { config: [{ slug: "header", fields: FIELDS }] },
    config: { localization: { defaultLocale: "en", locales: ["en", "de"] } },
  } as unknown as Payload;
  return { store, payload };
};

const provider: TranslationProvider = {
  translate: async (texts: TranslationInput): Promise<TranslationOutput> => {
    return Object.fromEntries(
      Object.entries(texts).map(([index, value]) => [
        index,
        { kind: "text", text: `de:${value.kind === "text" ? value.text : ""}` },
      ])
    );
  },
};

const input: TranslateDocumentInput = {
  document: { kind: "global", global: "header" },
  sourceLng: "en",
  targetLng: "de",
  lists: DEFAULT_LIST_POLICY,
  publishOnTranslation: false,
  stillAskedToPublish: async () => true,
  previousAttempts: 0,
};

const run = async (payload: Payload) => {
  await translateDocument({ translationProvider: provider, schemaMap }, payload, input, {});
};

describe("two runs on a global with a list edit between them", () => {
  it("links the rows of the first run to their source rows", async () => {
    const { store, payload } = world();

    await run(payload);

    expect(store.de.nav.map((row) => [row.translatorKitSource, row.label])).toEqual([
      ["a", "de:Home"],
    ]);
  });

  it("inserts the new row and re-translates the renamed one, with no append-or-replace question", async () => {
    const { store, payload } = world();
    await run(payload);

    store.en.nav = [
      { id: "a", label: "Start" },
      { id: "b", label: "News" },
    ];
    await run(payload);

    expect(
      store.de.nav
        .map((row) => [row.translatorKitSource, row.label])
        .sort(([left], [right]) => String(left).localeCompare(String(right)))
    ).toEqual([
      ["a", "de:Start"],
      ["b", "de:News"],
    ]);
  });
});
