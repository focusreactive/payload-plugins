import type { Payload } from "payload";

import type { DocumentAddress } from "../../../core/domain/document-address/index.js";
import { ModuleWroteTheRunsOwnDocument } from "./ModuleWroteTheRunsOwnDocument.js";
import type { GuardedWrite } from "./ModuleWroteTheRunsOwnDocument.js";
import type { RunTarget } from "./TranslationRun.interface.js";

type OwnDocument = {
  readonly writes: readonly GuardedWrite[];
  readonly nameKey: "collection" | "slug";
  readonly name: string;
};

const COLLECTION_WRITES: readonly GuardedWrite[] = [
  "create",
  "update",
  "delete",
  "duplicate",
  "restoreVersion",
];

const GLOBAL_WRITES: readonly GuardedWrite[] = ["updateGlobal", "restoreGlobalVersion"];

function ownDocumentOf(document: DocumentAddress): OwnDocument {
  if (document.kind === "global") {
    return { writes: GLOBAL_WRITES, nameKey: "slug", name: document.global };
  }
  return { writes: COLLECTION_WRITES, nameKey: "collection", name: document.collection };
}

/**
 * The `payload` a chain module is handed: writes to the run's own collection or global reject with
 * {@link ModuleWroteTheRunsOwnDocument}, since they would bypass the route and queue checks; a
 * collection sharing a global's slug is not the run's own.
 *
 * Built by prototype delegation, so own-key enumeration (`Object.keys`, object spread) sees only the
 * guarded methods. `payload.db` reaches the database directly and is not covered.
 */
export function payloadForModules(payload: Payload, target: RunTarget): Payload {
  const { document } = target;
  const { writes, nameKey, name } = ownDocumentOf(document);

  const overrides = Object.fromEntries(
    writes.map((operation) => [
      operation,
      // TypeScript cannot call the union of these overloaded signatures with one argument type.
      (args: Record<string, unknown>) =>
        args[nameKey] === name
          ? Promise.reject(new ModuleWroteTheRunsOwnDocument(operation, document))
          : (payload[operation as "update"] as unknown as (a: typeof args) => Promise<unknown>)(
              args
            ),
    ])
  );

  return Object.assign(Object.create(payload) as Payload, overrides);
}
