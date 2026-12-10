import type { PayloadRequest } from "payload";

import {
  logFieldsOf,
  storedKeyOf,
  type DocumentAddress,
} from "../../../core/domain/document-address/index.js";
import type { SourceFingerprinter } from "../../../core/domain/content-projection/sourceFingerprinter.js";
import { hasSourceContentChanged } from "../../../core/domain/auto-translate/index.js";
import { admitWork } from "../../../core/domain/runs/index.js";
import { AUTO_TRANSLATE_SKIP_CONTEXT_KEY } from "../../../types/AutoTranslateContext.js";
import { authorisedByTheSave } from "../../shared/access/authorised.js";
import { authCollectionsOf, identityOf, requesterOf } from "../../shared/payload/identityOf.js";
import type { RequestScope } from "../../shared/payload/RequestScope.shapes.js";
import { swallowOrThrow } from "../../shared/payload/swallowOrThrow.js";
import {
  worldOfCollection,
  type CollectionVersions,
} from "../../shared/payload/worldOfCollection.js";
import { addressOfRun, type RunRecordStoreFactory } from "../runs/index.js";
import type { TaskRunnerFactory } from "../task-runner/index.js";

import {
  buildAutoTranslateTasks,
  passesPublishGate,
  type AutoTranslatePolicyResolver,
} from "./AutoTranslate.policy.js";

export type EnqueueAfterSaveDeps = {
  resolvePolicy: AutoTranslatePolicyResolver;
  fingerprintOf: SourceFingerprinter;
  taskRunnerFactory: TaskRunnerFactory;
  runRecordStoreFactory: RunRecordStoreFactory;
};

export type SavedDocument = {
  doc: Record<string, unknown>;
  previousDoc: Record<string, unknown> | null | undefined;
  req: PayloadRequest;
  versions: CollectionVersions;
};

export async function enqueueAfterSave(
  deps: EnqueueAfterSaveDeps,
  address: DocumentAddress,
  { doc, previousDoc, req, versions }: SavedDocument
): Promise<void> {
  const { resolvePolicy, fingerprintOf, taskRunnerFactory, runRecordStoreFactory } = deps;
  const transactionID = await req.transactionID;
  const scope: RequestScope = transactionID == null ? {} : { transactionID };
  const about = logFieldsOf(address);
  const skipBecause = (msg: string) => {
    req.payload.logger.warn({ ...about, msg });
  };

  await swallowOrThrow(
    scope,
    async () => {
      const skipAutoTranslate = req.context?.[AUTO_TRANSLATE_SKIP_CONTEXT_KEY];
      const localization = req.payload.config.localization;

      if (skipAutoTranslate) return;

      const policy = resolvePolicy(address);
      if (!policy) return;

      if (!localization) {
        return skipBecause(
          "translator: auto-translate skipped — localization is disabled, so there is no original to translate from"
        );
      }
      const sourceLocale = localization.defaultLocale;

      if (req.locale !== sourceLocale) return;

      const world = worldOfCollection(versions);
      if (!passesPublishGate(doc, world)) return;

      const baseline =
        world.kind === "layered"
          ? await world.previousPublished({
              payload: req.payload,
              document: address,
              locale: sourceLocale,
              scope,
            })
          : previousDoc;

      if (!hasSourceContentChanged(baseline, doc, address, fingerprintOf)) return;

      const tasks = buildAutoTranslateTasks({
        policy,
        document: address,
        sourceLocale,
        doc,
        world,
        now: Date.now(),
      });
      if (tasks.length === 0) return;

      const identity = identityOf(req, authCollectionsOf(req.payload), req.payload.logger);
      if (identity.kind === "unnameable") {
        return skipBecause(
          "translator: auto-translate skipped, because the save carries an actor this project cannot name"
        );
      }

      const runs = runRecordStoreFactory(req.payload, scope);
      const live =
        address.kind === "collection"
          ? await runs.findLiveForDocuments(address.collection, [address.id])
          : (await runs.findByDocument(storedKeyOf(address))).filter(
              (row) => row.settledAt === null
            );
      const { admitted, busyDocuments } = admitWork({
        work: authorisedByTheSave(tasks, requesterOf(identity)),
        inFlight: live.map((row) => ({ document: addressOfRun(row) })),
      });
      if (busyDocuments.length > 0) {
        return skipBecause(
          "translator: auto-translate skipped, because this document already has a translation run under way"
        );
      }

      await taskRunnerFactory.create(req.payload).enqueue(admitted, scope);
    },
    (error) =>
      req.payload.logger.error({
        ...about,
        err: error,
        msg: "translator: auto-translate hook failed",
      })
  );
}
