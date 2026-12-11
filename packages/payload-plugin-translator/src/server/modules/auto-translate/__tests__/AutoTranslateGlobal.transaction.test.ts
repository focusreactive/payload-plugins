import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CollectionSlug, Field, GlobalAfterChangeHook } from "payload";
import { APIError } from "payload";

import { TransportError } from "../../../../translation-providers/shared/errors/index.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import { makeCollectionPolicyResolver } from "../AutoTranslate.policy.js";
import { makeAutoTranslateGlobalHook } from "../AutoTranslateGlobal.hook.js";
import { fingerprintsOf } from "../../provenance/__tests__/fixtures/fingerprinter.js";
import { storeDouble } from "../../runs/__tests__/fixtures/runRecordStore.js";
import { saveRuntime, SAVER } from "./fixtures/saveRuntime.js";

const schemaMap: CollectionSchemaMap = new Map([
  [
    "global:header" as CollectionSlug,
    [{ name: "title", type: "text", localized: true }] as Field[],
  ],
]);
const logger = { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() };

const setup = (enqueue: ReturnType<typeof vi.fn>) => {
  return makeAutoTranslateGlobalHook({
    resolvePolicy: makeCollectionPolicyResolver(
      new Map([["global:header", { targets: ["de"], debounceMs: 0 }]])
    ),
    fingerprintOf: fingerprintsOf(schemaMap),
    ...saveRuntime({
      taskRunnerFactory: { create: vi.fn().mockReturnValue({ enqueue }) } as never,
      runRecordStoreFactory: () => storeDouble(),
    }),
  });
};

const argsWith = (req: Record<string, unknown>) => {
  return {
    doc: { title: "NEW" },
    previousDoc: { title: "OLD" },
    global: { slug: "header" },
    req: {
      user: SAVER,
      locale: "en",
      context: {},
      payload: {
        logger,
        config: {
          localization: { defaultLocale: "en", locales: ["en", "de"], localeCodes: ["en", "de"] },
        },
      },
      ...req,
    },
  } as unknown as Parameters<GlobalAfterChangeHook>[0];
};

describe("the global auto-translate hook inside the triggering transaction", () => {
  beforeEach(() => vi.clearAllMocks());

  it("hands the request's transaction id to enqueue", async () => {
    const enqueue = vi.fn().mockResolvedValue(undefined);
    await setup(enqueue)(argsWith({ transactionID: "tx-5" }));
    expect(enqueue).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ transactionID: "tx-5" })
    );
  });

  it("swallows a failure of ours inside the transaction, logs it and names the global", async () => {
    const enqueue = vi.fn().mockRejectedValue(new TransportError("queue down"));
    await expect(
      Promise.resolve(setup(enqueue)(argsWith({ transactionID: "tx-1" })))
    ).resolves.toBeDefined();
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ global: "header" }));
  });

  it("lets a failure that did not come from the translator out of the transaction", async () => {
    const fromPayload = new APIError("Validation failed", 400);
    const enqueue = vi.fn().mockRejectedValue(fromPayload);
    await expect(Promise.resolve(setup(enqueue)(argsWith({ transactionID: "tx-1" })))).rejects.toBe(
      fromPayload
    );
  });

  it("swallows the same failure when there is no transaction to lose", async () => {
    const enqueue = vi.fn().mockRejectedValue(new APIError("Validation failed", 400));
    await expect(Promise.resolve(setup(enqueue)(argsWith({})))).resolves.toBeDefined();
  });
});
