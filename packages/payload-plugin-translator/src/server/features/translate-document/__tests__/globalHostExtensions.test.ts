import type { Payload } from "payload";
import { describe, expect, it, vi } from "vitest";

import type { DocumentAddress } from "../../../../core/domain/document-address/index.js";
import { DEFAULT_LIST_POLICY } from "../../../../core/domain/row-pairing/index.js";
import type {
  TranslationInput,
  TranslationOutput,
  TranslationProvider,
} from "../../../../core/domain/translation-providers/index.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import type { ChainMember } from "../../../modules/translation-run/index.js";
import type { TranslateDocumentInput } from "../TranslateDocument.types.js";
import { translateDocument } from "../translateDocument.js";

const GLOBAL: DocumentAddress = { kind: "global", global: "header" };

const schemaMap = new Map([
  ["global:header", [{ name: "tagline", type: "text", localized: true }]],
]) as unknown as CollectionSchemaMap;

const payloadDouble = () => {
  const findGlobal = vi.fn(async () => ({ tagline: "Hello" }));
  const updateGlobal = vi.fn(async () => ({}));
  return {
    findGlobal,
    updateGlobal,
    findByID: vi.fn(),
    update: vi.fn(),
    logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
    collections: {},
    globals: {
      config: [{ slug: "header", fields: [{ name: "tagline", type: "text", localized: true }] }],
    },
    config: { localization: { defaultLocale: "en", locales: ["en", "de"] } },
  } as unknown as Payload & { findGlobal: typeof findGlobal; updateGlobal: typeof updateGlobal };
};

const asHallo = (texts: TranslationInput): TranslationOutput => {
  return Object.fromEntries(
    Object.keys(texts).map((key) => [key, { kind: "text", text: "Hallo" }])
  );
};

const input: TranslateDocumentInput = {
  document: GLOBAL,
  sourceLng: "en",
  targetLng: "de",
  lists: DEFAULT_LIST_POLICY,
  publishOnTranslation: false,
  stillAskedToPublish: async () => true,
  previousAttempts: 0,
};

describe("a run on a global, seen by what a host plugs in", () => {
  it("hands a provider the global's address, with no collection and no id, and writes through updateGlobal", async () => {
    const seen: DocumentAddress[] = [];
    const provider: TranslationProvider = {
      translate: vi.fn(async (texts, request) => {
        seen.push(request.document);
        return asHallo(texts);
      }),
    };
    const payload = payloadDouble();

    await translateDocument({ translationProvider: provider, schemaMap }, payload, input, {});

    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((document) => document.kind === "global")).toBe(true);
    expect(seen[0]).toStrictEqual({ kind: "global", global: "header" });
    expect(payload.updateGlobal).toHaveBeenCalledTimes(1);
    expect(payload.update).not.toHaveBeenCalled();
  });

  it("hands a run module the same address before the run and after the save", async () => {
    const targets: DocumentAddress[] = [];
    const auditing: ChainMember = {
      name: "audit",
      beforeTranslation: async ({ target }) => {
        targets.push(target.document);
        return {};
      },
      afterSave: async ({ target }) => {
        targets.push(target.document);
      },
    };
    const provider: TranslationProvider = {
      translate: vi.fn(async (texts) => asHallo(texts)),
    };

    await translateDocument(
      { translationProvider: provider, schemaMap, modules: [auditing] },
      payloadDouble(),
      input,
      {}
    );

    expect(targets).toStrictEqual([GLOBAL, GLOBAL]);
  });
});
