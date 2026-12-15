import { vi } from "vitest";
import type { createLocalReq } from "payload";

import type { TranslatorGate } from "../../../../../types/TranslatorAccess.types";
import type { AutoTranslateRuntime } from "../../EnqueueAfterSave.types";
import { storeDouble } from "../../../runs/__tests__/fixtures/runRecordStore";

export const SAVER = { id: "anna", collection: "users", _strategy: "local-jwt" } as const;

export const granting: TranslatorGate = () => true;

/** A local request the way `createLocalReq` builds one, without booting Payload. */
export const buildGateRequest = vi.fn(async ({ user, req }: { user?: unknown; req?: object }) => {
  return { user, ...req, context: {}, payloadAPI: "local" };
}) as unknown as typeof createLocalReq;

export function saveRuntime(over: Partial<AutoTranslateRuntime> = {}): AutoTranslateRuntime {
  return {
    taskRunnerFactory: { create: vi.fn() } as unknown as AutoTranslateRuntime["taskRunnerFactory"],
    runRecordStoreFactory: () => storeDouble(),
    gates: { translate: granting, publish: granting },
    buildRequest: buildGateRequest,
    ...over,
  };
}
