import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Payload, CollectionSlug } from "payload";
import { translateDocument } from "../translateDocument.js";
import type { TranslateDocumentDeps, TranslateDocumentInput } from "../TranslateDocument.types.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import { translateContent } from "../../../../core/translation-pipeline/index.js";
import {
  nothingSent,
  pipelineResult,
} from "../../../../core/translation-pipeline/__tests__/fixtures/pipelineResult.js";
import { DEFAULT_LIST_POLICY } from "../../../../core/domain/row-pairing/index.js";

vi.mock("../../../../core/translation-pipeline/index.js", async () => {
  const fixture =
    await import("../../../../core/translation-pipeline/__tests__/fixtures/pipelineResult.js");
  return { translateContent: vi.fn().mockResolvedValue(fixture.nothingSent) };
});

vi.mock("../../../../core/domain/content-projection/computeFieldFingerprints.js", () => ({
  fingerprintFieldContents: vi.fn(() => ({ title: "fp-fixed" })),
  HASH_LENGTH: 16,
  SOURCE_HASH_PATTERN: /^[0-9a-f]{16}$/u,
}));

type UpdateArgs = Record<string, unknown>;

const isPublishWrite = (args: UpdateArgs) => {
  return "publishSpecificLocale" in args;
};

describe("publishing after a translation, when the run is still asked to publish", () => {
  let payload: Payload;
  let update: ReturnType<typeof vi.fn<(args: UpdateArgs) => Promise<unknown>>>;
  let deps: TranslateDocumentDeps;

  const createInput = (
    overrides: Partial<TranslateDocumentInput> = {}
  ): TranslateDocumentInput => ({
    lists: DEFAULT_LIST_POLICY,
    document: { kind: "collection", collection: "posts", id: "doc-123" },
    sourceLng: "en",
    targetLng: "de",
    publishOnTranslation: true,
    stillAskedToPublish: async () => {
      return true;
    },
    previousAttempts: 0,
    ...overrides,
  });

  const enableDrafts = () => {
    (payload.collections["posts"].config as { versions: unknown }).versions = { drafts: true };
  };

  const publishWrites = () => {
    return update.mock.calls.map(([args]) => args).filter(isPublishWrite);
  };

  const translationSaves = () => {
    return update.mock.calls.map(([args]) => args).filter((args) => !isPublishWrite(args));
  };

  const translatesToHallo = () => {
    vi.mocked(translateContent).mockResolvedValue(pipelineResult({ title: "Hallo" }));
  };

  const sendsNothing = () => {
    vi.mocked(translateContent).mockResolvedValue(nothingSent);
  };

  const answering = (answer: boolean) => {
    return vi.fn<() => Promise<boolean>>(async () => {
      return answer;
    });
  };

  const run = (input: TranslateDocumentInput) => {
    return translateDocument(deps, payload, input, {});
  };

  beforeEach(() => {
    vi.clearAllMocks();

    update = vi.fn<(args: UpdateArgs) => Promise<unknown>>().mockResolvedValue({});

    payload = {
      findByID: vi.fn().mockResolvedValue({ id: "doc-123", title: "Test" }),
      update,
      logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
      collections: {
        posts: { config: { versions: undefined } },
      },
    } as unknown as Payload;

    deps = {
      translationProvider: { translate: vi.fn().mockResolvedValue({}) },
      schemaMap: new Map([
        ["posts" as CollectionSlug, [{ name: "title", type: "text", localized: true }]],
      ]) as CollectionSchemaMap,
    };

    enableDrafts();
    translatesToHallo();
  });

  describe("the re-read says the run is still asked to publish", () => {
    it("publishes once, in the target locale as published", async () => {
      const stillAskedToPublish = answering(true);

      await run(createInput({ stillAskedToPublish }));

      expect(publishWrites()).toHaveLength(1);
      expect(publishWrites()[0]).toMatchObject({
        publishSpecificLocale: "de",
        data: expect.objectContaining({ _status: "published" }),
      });
    });

    it("saves the translation as a draft", async () => {
      await run(createInput({ stillAskedToPublish: answering(true) }));

      expect(translationSaves()).toHaveLength(1);
      expect(translationSaves()[0]).toMatchObject({ draft: true, locale: "de" });
    });

    it("reads the decision once", async () => {
      const stillAskedToPublish = answering(true);

      await run(createInput({ stillAskedToPublish }));

      expect(stillAskedToPublish).toHaveBeenCalledTimes(1);
    });
  });

  describe("the re-read says the publish was withdrawn", () => {
    it("keeps the translation as a draft", async () => {
      await run(createInput({ stillAskedToPublish: answering(false) }));

      expect(translationSaves()).toHaveLength(1);
      expect(translationSaves()[0]).toMatchObject({ draft: true, locale: "de" });
    });

    it("makes no publish write", async () => {
      await run(createInput({ stillAskedToPublish: answering(false) }));

      expect(publishWrites()).toHaveLength(0);
    });

    it("never writes a published status", async () => {
      await run(createInput({ stillAskedToPublish: answering(false) }));

      const statuses = update.mock.calls.map(([args]) => {
        return (args.data as { _status?: string } | undefined)?._status;
      });
      expect(statuses).not.toContain("published");
    });

    it("reads the decision once", async () => {
      const stillAskedToPublish = answering(false);

      await run(createInput({ stillAskedToPublish }));

      expect(stillAskedToPublish).toHaveBeenCalledTimes(1);
    });
  });

  describe("when the decision is read", () => {
    it("reads it after the translation is saved and before the publish write", async () => {
      const events: string[] = [];
      update.mockImplementation(async (args) => {
        events.push(isPublishWrite(args) ? "publish" : "translation save");
        return {};
      });
      const stillAskedToPublish = vi.fn<() => Promise<boolean>>(async () => {
        events.push("re-read");
        return true;
      });

      await run(createInput({ stillAskedToPublish }));

      expect(events).toEqual(["translation save", "re-read", "publish"]);
    });

    it("sees a withdrawal committed while the translation call is running", async () => {
      let withdrawn = false;
      vi.mocked(translateContent).mockImplementation(async () => {
        withdrawn = true;
        return pipelineResult({ title: "Hallo" });
      });
      const stillAskedToPublish = vi.fn<() => Promise<boolean>>(async () => {
        return !withdrawn;
      });

      await run(createInput({ stillAskedToPublish }));

      expect(stillAskedToPublish).toHaveBeenCalledTimes(1);
      expect(publishWrites()).toHaveLength(0);
    });

    it("keeps the draft when the withdrawal was committed during the translation call", async () => {
      let withdrawn = false;
      vi.mocked(translateContent).mockImplementation(async () => {
        withdrawn = true;
        return pipelineResult({ title: "Hallo" });
      });

      await run(
        createInput({
          stillAskedToPublish: async () => {
            return !withdrawn;
          },
        })
      );

      expect(translationSaves()).toHaveLength(1);
      expect(translationSaves()[0]).toMatchObject({ draft: true });
    });

    it("sees a withdrawal committed while the translation is being saved", async () => {
      let withdrawn = false;
      update.mockImplementation(async (args) => {
        if (!isPublishWrite(args)) {
          withdrawn = true;
        }
        return {};
      });
      const stillAskedToPublish = vi.fn<() => Promise<boolean>>(async () => {
        return !withdrawn;
      });

      await run(createInput({ stillAskedToPublish }));

      expect(stillAskedToPublish).toHaveBeenCalledTimes(1);
      expect(publishWrites()).toHaveLength(0);
    });
  });

  describe("when publishing was not asked", () => {
    it("does not read the decision when publishOnTranslation is off", async () => {
      const stillAskedToPublish = answering(true);

      await run(createInput({ publishOnTranslation: false, stillAskedToPublish }));

      expect(stillAskedToPublish).toHaveBeenCalledTimes(0);
    });

    it("does not publish when publishOnTranslation is off", async () => {
      await run(createInput({ publishOnTranslation: false, stillAskedToPublish: answering(true) }));

      expect(publishWrites()).toHaveLength(0);
    });

    it("does not read the decision on a collection without drafts", async () => {
      (payload.collections["posts"].config as { versions: unknown }).versions = undefined;
      const stillAskedToPublish = answering(true);

      await run(createInput({ publishOnTranslation: true, stillAskedToPublish }));

      expect(stillAskedToPublish).toHaveBeenCalledTimes(0);
    });

    it("does not publish on a collection without drafts", async () => {
      (payload.collections["posts"].config as { versions: unknown }).versions = undefined;

      await run(createInput({ publishOnTranslation: true, stillAskedToPublish: answering(true) }));

      expect(publishWrites()).toHaveLength(0);
    });
  });

  describe("retries", () => {
    it("publishes on the retry when the first attempt found the publish withdrawn and the retry did not", async () => {
      const first = answering(false);
      const retry = answering(true);

      await run(createInput({ stillAskedToPublish: first, previousAttempts: 0 }));
      const publishedAfterFirst = publishWrites().length;
      await run(createInput({ stillAskedToPublish: retry, previousAttempts: 1 }));

      expect(publishedAfterFirst).toBe(0);
      expect(publishWrites()).toHaveLength(1);
    });

    it("reads the decision once on each attempt when it flips between them", async () => {
      const first = answering(false);
      const retry = answering(true);

      await run(createInput({ stillAskedToPublish: first, previousAttempts: 0 }));
      await run(createInput({ stillAskedToPublish: retry, previousAttempts: 1 }));

      expect(first).toHaveBeenCalledTimes(1);
      expect(retry).toHaveBeenCalledTimes(1);
    });

    it("publishes on both attempts when the decision holds on both", async () => {
      const first = answering(true);
      const retry = answering(true);

      await run(createInput({ stillAskedToPublish: first, previousAttempts: 0 }));
      const publishedAfterFirst = publishWrites().length;
      await run(createInput({ stillAskedToPublish: retry, previousAttempts: 1 }));

      expect(publishedAfterFirst).toBe(1);
      expect(publishWrites()).toHaveLength(2);
    });

    it("reads the decision once on each attempt when it holds on both", async () => {
      const first = answering(true);
      const retry = answering(true);

      await run(createInput({ stillAskedToPublish: first, previousAttempts: 0 }));
      await run(createInput({ stillAskedToPublish: retry, previousAttempts: 1 }));

      expect(first).toHaveBeenCalledTimes(1);
      expect(retry).toHaveBeenCalledTimes(1);
    });
  });

  describe("when nothing was sent to translate", () => {
    beforeEach(() => {
      sendsNothing();
    });

    it("publishes when the re-read says the run is still asked to", async () => {
      await run(createInput({ stillAskedToPublish: answering(true) }));

      expect(publishWrites()).toHaveLength(1);
      expect(publishWrites()[0]).toMatchObject({ publishSpecificLocale: "de" });
    });

    it("reads the decision once when it says the run is still asked to publish", async () => {
      const stillAskedToPublish = answering(true);

      await run(createInput({ stillAskedToPublish }));

      expect(stillAskedToPublish).toHaveBeenCalledTimes(1);
    });

    it("does not publish when the re-read says the publish was withdrawn", async () => {
      await run(createInput({ stillAskedToPublish: answering(false) }));

      expect(publishWrites()).toHaveLength(0);
    });

    it("reads the decision once when it says the publish was withdrawn", async () => {
      const stillAskedToPublish = answering(false);

      await run(createInput({ stillAskedToPublish }));

      expect(stillAskedToPublish).toHaveBeenCalledTimes(1);
    });
  });
});
