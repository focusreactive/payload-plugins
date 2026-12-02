import { describe, it, expect, vi, beforeEach } from "vitest";
import type { CollectionAfterChangeHook, CollectionSlug, Field } from "payload";

import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import type { TranslatorAccess } from "../../../shared/access/index.js";
import type { TaskRunnerFactory } from "../../task-runner/TaskRunnerProvider.interface.js";
import { accessWith, deny } from "../../../features/_lib/__tests__/jobFixtures.js";
import { EDITOR, guardManaging } from "../../../features/_lib/__tests__/panelHarness.js";
import { makeCollectionPolicyResolver } from "../AutoTranslate.policy.js";
import type { NormalizedAutoTranslatePolicy } from "../AutoTranslate.policy.js";
import { makeAutoTranslateHook } from "../AutoTranslateEnqueue.hook.js";

vi.mock("@focus-reactive/payload-plugin-guard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@focus-reactive/payload-plugin-guard")>()),
  principalOf: async (req: { user?: unknown }) =>
    req.user ? { kind: "panel", channel: "session", user: req.user } : { kind: "anonymous" },
}));

const schemaMap: CollectionSchemaMap = new Map([
  ["posts" as CollectionSlug, [{ name: "title", type: "text", localized: true }] as Field[]],
]);
const policy: NormalizedAutoTranslatePolicy = {
  targets: ["de"],
  strategy: "overwrite",
  debounceMs: 0,
};
const logger = { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() };

function setup(access: Partial<TranslatorAccess> = {}) {
  const enqueue = vi.fn().mockResolvedValue(undefined);
  const taskRunnerFactory = {
    create: vi.fn().mockReturnValue({ enqueue }),
  } as unknown as TaskRunnerFactory;
  const hook = makeAutoTranslateHook({
    resolvePolicy: makeCollectionPolicyResolver(new Map([["posts", policy]])),
    schemaMap,
    taskRunnerFactory,
    access: accessWith(access),
    guard: guardManaging(),
  });
  return { hook, enqueue };
}

function hookArgs(req: Record<string, unknown>) {
  return {
    doc: { id: "1", title: "NEW", _status: "published" },
    previousDoc: { id: "1", title: "OLD", _status: "published" },
    collection: { slug: "posts", versions: { drafts: true } },
    operation: "update",
    req: {
      user: EDITOR,
      locale: "en",
      context: {},
      payload: {
        logger,
        config: { localization: { defaultLocale: "en", locales: ["en", "de"] } },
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

    const [, scope] = enqueue.mock.calls[0] as [unknown, Record<string, unknown>];
    expect(scope).toMatchObject({ requester: { userId: "anna", userCollection: "users" } });
  });

  it("queues nothing when the save carried no user, since there are no rights to translate with", async () => {
    const { hook, enqueue } = setup();

    await hook(hookArgs({ user: null }));

    expect(enqueue).not.toHaveBeenCalled();
  });

  it("queues nothing when the saving user does not hold the translate capability", async () => {
    const { hook, enqueue } = setup({ translate: deny });

    await hook(hookArgs({ user: { id: "anna", collection: "users" } }));

    expect(enqueue).not.toHaveBeenCalled();
  });

  it("queues without publishing when the saving user does not hold the publish capability", async () => {
    const { hook, enqueue } = setup({ publish: deny });

    await hook(hookArgs({ user: { id: "anna", collection: "users" } }));

    const [tasks] = enqueue.mock.calls[0] as [Array<{ publishOnTranslation: boolean }>];
    expect(tasks.every((task) => task.publishOnTranslation === false)).toBe(true);
  });

  it("does not mutate the request a bulk update shares across every document", async () => {
    const { hook } = setup();
    const args = hookArgs({ user: { id: "anna", collection: "users" } });
    const before = JSON.stringify(Object.keys(args.req).sort());

    await hook(args);

    expect(JSON.stringify(Object.keys(args.req).sort())).toBe(before);
  });
});
