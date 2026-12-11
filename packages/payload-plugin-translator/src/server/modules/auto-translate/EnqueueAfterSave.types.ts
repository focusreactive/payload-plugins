import type { createLocalReq, PayloadRequest } from "payload";

import type { SourceFingerprinter } from "../../../core/domain/content-projection/sourceFingerprinter.js";
import type { TranslatorGate } from "../../../types/TranslatorAccess.types.js";
import type { Requester } from "../../shared/payload/RequestScope.shapes.js";
import type { CollectionVersions } from "../../shared/payload/worldOfCollection.js";
import type { RunRecordStoreFactory } from "../runs/index.js";
import type { TaskRunnerFactory } from "../task-runner/index.js";
import type { TaskInput } from "../task-runner/types.js";

import type { AutoTranslatePolicyResolver } from "./AutoTranslate.policy.js";

/**
 * An absent gate refuses: no `translate` queues nothing, no `publish` leaves translations as drafts.
 */
export type SaveGates = {
  readonly translate: TranslatorGate | undefined;
  readonly publish: TranslatorGate | undefined;
};

export type SaveRight = keyof SaveGates;

export type AutoTranslateRuntime = {
  readonly taskRunnerFactory: TaskRunnerFactory;
  readonly runRecordStoreFactory: RunRecordStoreFactory;
  readonly gates: SaveGates;
  readonly buildRequest: typeof createLocalReq;
};

export type EnqueueAfterSaveDeps = AutoTranslateRuntime & {
  readonly resolvePolicy: AutoTranslatePolicyResolver;
  readonly fingerprintOf: SourceFingerprinter;
};

export type SavedDocument = {
  doc: Record<string, unknown>;
  previousDoc: Record<string, unknown> | null | undefined;
  req: PayloadRequest;
  versions: CollectionVersions;
};

export type SaverVerdict =
  | { readonly kind: "skip"; readonly because: string; readonly withdrawnPublishes: number }
  | {
      readonly kind: "queue";
      readonly requester: Requester;
      readonly tasks: TaskInput[];
      readonly withdrawnPublishes: number;
    };
