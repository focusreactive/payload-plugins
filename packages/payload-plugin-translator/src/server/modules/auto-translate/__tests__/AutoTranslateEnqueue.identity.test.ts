import { describe, it, expect, vi, beforeEach } from "vitest";
import type { CollectionAfterChangeHook, CollectionSlug, Field } from "payload";

import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import type { TaskRunnerFactory } from "../../task-runner/TaskRunnerProvider.interface.js";
import { makeCollectionPolicyResolver } from "../AutoTranslate.policy.js";
import type { NormalizedAutoTranslatePolicy } from "../AutoTranslate.policy.js";
import { makeAutoTranslateHook } from "../AutoTranslateEnqueue.hook.js";
import { fingerprintsOf } from "../../provenance/__tests__/fixtures/fingerprinter.js";
import { storeDouble } from "../../runs/__tests__/fixtures/runRecordStore.js";
import { publishedHistory } from "./publishedHistory.js";
import { asAsked } from "../../../features/enqueue-translation/__tests__/asAsked.js";
import type { AuthorisedWork } from "../../../shared/access/authorised.js";
import { saveRuntime, SAVER } from "./fixtures/saveRuntime.js";

const schemaMap: CollectionSchemaMap = new Map([
  ["posts" as CollectionSlug, [{ name: "title", type: "text", localized: true }] as Field[]],
]);
const policy: NormalizedAutoTranslatePolicy = {
  targets: ["de"],
  debounceMs: 0,
};
const logger = { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() };

function setup() {
  const enqueue = vi.fn().mockResolvedValue(undefined);
  const taskRunnerFactory = {
    create: vi.fn().mockReturnValue({ enqueue }),
  } as unknown as TaskRunnerFactory;
  const hook = makeAutoTranslateHook({
    resolvePolicy: makeCollectionPolicyResolver(new Map([["posts", policy]])),
    fingerprintOf: fingerprintsOf(schemaMap),
    ...saveRuntime({
      taskRunnerFactory,
      runRecordStoreFactory: () => storeDouble(),
    }),
  });
  return { hook, enqueue };
}

const DOC = { id: "1", title: "NEW", _status: "published" };
const PREVIOUS_PUBLISH = { id: "1", title: "OLD", _status: "published" };

function hookArgs(req: Record<string, unknown>) {
  return {
    doc: DOC,
    previousDoc: PREVIOUS_PUBLISH,
    collection: { slug: "posts", versions: { drafts: true } },
    operation: "update",
    req: {
      user: SAVER,
      locale: "en",
      context: {},
      payload: {
        logger,
        findVersions: publishedHistory(DOC, PREVIOUS_PUBLISH),
        config: {
          localization: { defaultLocale: "en", locales: ["en", "de"], localeCodes: ["en", "de"] },
        },
      },
      ...req,
    },
  } as unknown as Parameters<CollectionAfterChangeHook>[0];
}

// The editor who saved is the only identity this path has, and it is available right here. Dropping it
// is why a translated write has been landing with access control switched off.
describe("auto-translate hook — whose identity reaches the runner", () => {
  beforeEach(() => vi.clearAllMocks());

  it("hands the saving user to enqueue", async () => {
    const { hook, enqueue } = setup();

    await hook(hookArgs({ user: { id: "anna", collection: "users" } }));

    const [work] = enqueue.mock.calls[0] as [AuthorisedWork[]];
    expect(asAsked(work)[0]).toMatchObject({
      requester: { userId: "anna", userCollection: "users" },
    });
  });

  it("queues nothing when the save carried no user", async () => {
    const { hook, enqueue } = setup();

    await hook(hookArgs({ user: null }));

    expect(enqueue).not.toHaveBeenCalled();
  });

  it("queues nothing for a saving user this project cannot name", async () => {
    const { hook, enqueue } = setup();

    await hook(
      hookArgs({
        user: { id: "anna" },
        payload: {
          logger,
          findVersions: publishedHistory(DOC, PREVIOUS_PUBLISH),
          config: {
            localization: { defaultLocale: "en", locales: ["en", "de"], localeCodes: ["en", "de"] },
            collections: [
              { slug: "admins", auth: {} },
              { slug: "editors", auth: {} },
            ],
          },
        },
      })
    );

    expect(enqueue).not.toHaveBeenCalled();
    // Without this the case would also pass when the hook fell over before reaching the guard.
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ msg: expect.stringContaining("cannot name") })
    );
  });

  it("says why it skipped, rather than failing the editor's save", async () => {
    const { hook } = setup();

    await expect(
      hook(
        hookArgs({
          user: { id: "anna" },
          payload: {
            logger,
            findVersions: publishedHistory(DOC, PREVIOUS_PUBLISH),
            config: {
              localization: {
                defaultLocale: "en",
                locales: ["en", "de"],
                localeCodes: ["en", "de"],
              },
              collections: [
                { slug: "admins", auth: {} },
                { slug: "editors", auth: {} },
              ],
            },
          },
        })
      )
    ).resolves.toBeDefined();

    // `identityOf` warns too, so this must name the hook's own line or it proves nothing.
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ msg: expect.stringContaining("cannot name") })
    );
  });

  it("does not mutate the request a bulk update shares across every document", async () => {
    const { hook } = setup();
    const args = hookArgs({ user: { id: "anna", collection: "users" } });
    const before = JSON.stringify(Object.keys(args.req).sort());

    await hook(args);

    expect(JSON.stringify(Object.keys(args.req).sort())).toBe(before);
  });
});
