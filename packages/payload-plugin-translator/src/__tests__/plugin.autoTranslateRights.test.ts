import { describe, expect, it, vi } from "vitest";
import type { CollectionConfig, Config } from "payload";

import { withAutoTranslate } from "../auto-translate-config.js";
import { documentTranslation } from "../composition/modules/index.js";
import type { TranslationProvider } from "../core/domain/translation-providers/index.js";
import { askOf, type AuthorisedWork } from "../server/shared/access/authorised.js";
import type { TaskRunnerProvider } from "../server/modules/task-runner/index.js";
import type { TranslatorGate } from "../types/TranslatorAccess.types.js";
import { translatorPlugin } from "../plugin.js";

vi.mock("payload", async (importOriginal) => {
  const original = await importOriginal<typeof import("payload")>();
  return {
    ...original,
    createLocalReq: vi.fn(async ({ user, req }: { user?: unknown; req?: object }) => {
      return { user, ...req, context: {}, payloadAPI: "local" };
    }),
  };
});

const provider: TranslationProvider = { translate: vi.fn().mockResolvedValue({}) };
const SAVER = { id: "anna", collection: "users", _strategy: "local-jwt" };
const granting: TranslatorGate = () => true;
const refusing: TranslatorGate = () => false;

const posts: CollectionConfig = {
  slug: "posts",
  versions: { drafts: true },
  fields: [{ name: "title", type: "text", localized: true }],
};

const NEW = { id: "1", title: "NEW", _status: "published" };
const OLD = { id: "1", title: "OLD", _status: "published" };

type Save = (args: unknown) => Promise<unknown>;

async function builtHook(options: {
  translate: TranslatorGate;
  publish?: TranslatorGate;
}): Promise<{ hook: Save; enqueue: ReturnType<typeof vi.fn> }> {
  const enqueue = vi.fn().mockResolvedValue([]);
  const runner: TaskRunnerProvider = {
    capabilities: {},
    create: () => ({ enqueue }),
    configure: () => (config: Config) => config,
  };
  const modules =
    options.publish === undefined
      ? []
      : [
          documentTranslation({
            access: { translateInBulk: granting, publish: options.publish, manageJobs: granting },
          }),
        ];
  const built = await translatorPlugin({
    collections: [withAutoTranslate(posts, { targets: ["de"] })],
    translationProvider: provider,
    runner,
    access: { translate: options.translate },
    modules,
    components: [],
  })({
    collections: [withAutoTranslate(posts, { targets: ["de"] })],
    localization: { defaultLocale: "en", locales: ["en", "de"] },
  } as unknown as Config);

  const afterChange = built.collections?.find(({ slug }) => slug === "posts")?.hooks?.afterChange;
  const hook = afterChange?.find((one) => {
    return (one as { __translatorAutoTranslate?: boolean }).__translatorAutoTranslate === true;
  });
  return { hook: hook as unknown as Save, enqueue };
}

const savedBy = (user: unknown) => {
  const locales = ["en", "de"];
  return {
    doc: NEW,
    previousDoc: OLD,
    collection: { slug: "posts", versions: { drafts: true } },
    operation: "update",
    req: {
      user,
      locale: "en",
      context: {},
      payload: {
        logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
        findVersions: vi.fn().mockResolvedValue({ docs: [{ version: NEW }, { version: OLD }] }),
        find: vi.fn().mockResolvedValue({ docs: [] }),
        db: { updateMany: vi.fn().mockResolvedValue(null) },
        config: { localization: { defaultLocale: "en", locales, localeCodes: locales } },
      },
    },
  };
};

const publishFlags = (enqueue: ReturnType<typeof vi.fn>) => {
  const [work] = enqueue.mock.calls[0] as [AuthorisedWork[]];
  return work.map((each) => askOf(each).publishOnTranslation);
};

describe("auto-translate asks the saver's rights through the real plugin wiring", () => {
  it("publish gate reaches auto-translate: without documentTranslation a publish queues a draft", async () => {
    const { hook, enqueue } = await builtHook({ translate: granting });

    await hook(savedBy(SAVER));

    expect(publishFlags(enqueue)).toEqual([false]);
  });

  it("publish gate reaches auto-translate: with the module and a granting gate it queues a publish", async () => {
    const { hook, enqueue } = await builtHook({ translate: granting, publish: granting });

    await hook(savedBy(SAVER));

    expect(publishFlags(enqueue)).toEqual([true]);
  });

  it("translate but not publish: the run is queued and keeps the translations as drafts", async () => {
    const { hook, enqueue } = await builtHook({ translate: granting, publish: refusing });

    await hook(savedBy(SAVER));

    expect(publishFlags(enqueue)).toEqual([false]);
  });

  it("a saver who fails the translate gate queues nothing, even where publish is granted", async () => {
    const { hook, enqueue } = await builtHook({ translate: refusing, publish: granting });

    await hook(savedBy(SAVER));

    expect(enqueue).not.toHaveBeenCalled();
  });

  it("a save with no user queues nothing", async () => {
    const { hook, enqueue } = await builtHook({ translate: granting, publish: granting });

    await hook(savedBy(undefined));

    expect(enqueue).not.toHaveBeenCalled();
  });
});
