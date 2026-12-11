import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import type { CollectionSlug, Payload } from "payload";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { nothingSent } from "../../../../core/translation-pipeline/__tests__/fixtures/pipelineResult.js";
import { translateContent } from "../../../../core/translation-pipeline/index.js";
import type { PipelineResult } from "../../../../core/translation-pipeline/types/index.js";
import { DEFAULT_LIST_POLICY } from "../../../../core/domain/row-pairing/index.js";
import type { TranslationProvider } from "../../../../core/domain/translation-providers/index.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import { translateDocument } from "../../../features/translate-document/translateDocument.js";
import type {
  TranslateDocumentDeps,
  TranslateDocumentInput,
} from "../../../features/translate-document/TranslateDocument.types.js";
import { toChainMember } from "../../plugin-config/toChainMember.js";
import type { TranslationModule } from "../../plugin-config/TranslationModule.interface.js";

vi.mock("../../../../core/translation-pipeline/index.js", async () => {
  const { pipelineResult } =
    await import("../../../../core/translation-pipeline/__tests__/fixtures/pipelineResult.js");
  return { translateContent: vi.fn().mockResolvedValue(pipelineResult({ title: "Titel" })) };
});

const answeredWith = (result: PipelineResult) =>
  vi.mocked(translateContent).mockResolvedValueOnce(result);

const input = (over: Partial<TranslateDocumentInput> = {}): TranslateDocumentInput => ({
  lists: DEFAULT_LIST_POLICY,
  document: { kind: "collection", collection: "posts", id: "doc-123" },
  sourceLng: "en",
  targetLng: "de",
  publishOnTranslation: false,
  stillAskedToPublish: async () => true,
  previousAttempts: 0,
  ...over,
});

const LOCALIZED = [{ name: "title", type: "text", localized: true }];

describe("the afterSave contract", () => {
  let payload: Payload;
  let events: string[];
  let schemaMap: CollectionSchemaMap;

  const schemaWith = (fields: unknown[]) =>
    new Map([["posts" as CollectionSlug, fields]]) as CollectionSchemaMap;

  const hooked = (name: string, onAfterSave?: () => Promise<void>): TranslationModule => ({
    name,
    afterSave: async () => {
      events.push(`after:${name}`);
      await onAfterSave?.();
    },
  });

  const depsWith = (...modules: TranslationModule[]): TranslateDocumentDeps => ({
    translationProvider: { translate: vi.fn().mockResolvedValue({}) } as TranslationProvider,
    schemaMap,
    modules: modules.map(toChainMember),
  });

  beforeEach(() => {
    events = [];
    schemaMap = schemaWith(LOCALIZED);
    payload = {
      findByID: vi.fn().mockResolvedValue({ id: "doc-123", title: "Test" }),
      update: vi.fn().mockImplementation(async (args: { data: { _status?: string } }) => {
        events.push(args.data._status ? `publish:${args.data._status}` : "save");
        return {};
      }),
      logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
      collections: { posts: { config: { versions: { drafts: true } } } },
    } as unknown as Payload;
  });

  it("runs once the locale is saved and before publishing", async () => {
    const underTest = depsWith(hooked("first"), hooked("second"));

    await translateDocument(underTest, payload, input({ publishOnTranslation: true }), {});

    expect(events[0]).toBe("save");
    expect(events.at(-1)).toBe("publish:published");
    expect([...events.slice(1, -1)].sort()).toEqual(["after:first", "after:second"]);
  });

  it("is not called by an attempt that sends nothing", async () => {
    answeredWith(nothingSent);

    await translateDocument(depsWith(hooked("first")), payload, input(), {});

    expect(events).toEqual([]);
  });

  it("logs a throw under the module's name and goes on without it, when no transaction is open", async () => {
    const thrower = hooked("bad", async () => {
      throw new Error("boom");
    });

    await expect(
      translateDocument(depsWith(thrower, hooked("next")), payload, input(), {})
    ).resolves.toBeUndefined();

    expect(payload.logger.error).toHaveBeenCalledWith(expect.objectContaining({ module: "bad" }));
    expect(events).toContain("after:next");
  });

  it("fails the attempt under a runner that supplies a transaction, after the save it will roll back", async () => {
    const thrower = hooked("bad", async () => {
      throw new Error("boom");
    });

    await expect(
      translateDocument(depsWith(thrower), payload, input(), { transactionID: "tx-1" })
    ).rejects.toThrow("boom");

    expect(events).toEqual(["save", "after:bad"]);
  });
});

describe("the TranslationModule contract text", () => {
  const source = readFileSync(
    fileURLToPath(new URL("../../plugin-config/TranslationModule.interface.ts", import.meta.url)),
    "utf-8"
  );
  const flat = source.replace(/\s*\n\s*\*\s?/gu, " ");

  it.each([
    ["the attempts running out", /When the attempts run out/u],
    ["throw behaviour on the default runner", /logged under the module's name/u],
    ["throw behaviour under a transaction", /fails the attempt and rolls its save back/u],
    ["one instance per concurrent run", /One instance serves every concurrent translation/u],
    ["reading the saved locale as a draft", /read\s+it with `draft: true`/u],
    ["reads under a transactional runner", /does not see\s+the save/u],
    ["writes outside the attempt", /writes stay/u],
    ["the name grammar", /\[a-z0-9\]\[a-z0-9_-\]\*/u],
    ["no promise about the order of modules", /do not rely on the order of `modules`/u],
  ])("says %s", (_what, sentence) => {
    expect(flat).toMatch(sentence);
  });
});
