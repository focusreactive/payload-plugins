import {
  logFieldsOf,
  storedKeyOf,
  type DocumentAddress,
} from "../../../core/domain/document-address/index.js";
import { hasSourceContentChanged } from "../../../core/domain/auto-translate/index.js";
import { admitWork } from "../../../core/domain/runs/index.js";
import { AUTO_TRANSLATE_SKIP_CONTEXT_KEY } from "../../../types/AutoTranslateContext.js";
import { authorisedByTheSave } from "../../shared/access/authorised.js";
import type { RequestScope } from "../../shared/payload/RequestScope.shapes.js";
import { swallowOrThrow } from "../../shared/payload/swallowOrThrow.js";
import { worldOfCollection } from "../../shared/payload/worldOfCollection.js";
import { addressOfRun } from "../runs/index.js";

import { buildAutoTranslateTasks, passesPublishGate } from "./AutoTranslate.policy.js";
import type { EnqueueAfterSaveDeps, SavedDocument } from "./EnqueueAfterSave.types.js";
import { tasksForTheSaver } from "./tasksForTheSaver.js";

export async function enqueueAfterSave(
  deps: EnqueueAfterSaveDeps,
  address: DocumentAddress,
  { doc, previousDoc, req, versions }: SavedDocument
): Promise<void> {
  const { resolvePolicy, fingerprintOf, taskRunnerFactory, runRecordStoreFactory } = deps;
  const transactionID = await req.transactionID;
  const scope: RequestScope = transactionID == null ? {} : { transactionID };
  const about = logFieldsOf(address);
  const skipBecause = (msg: string, withdrawn = 0) => {
    req.payload.logger.warn({ ...about, ...(withdrawn > 0 ? { withdrawn } : {}), msg });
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

      const runs = runRecordStoreFactory(req.payload, scope);
      const saver = await tasksForTheSaver(deps, { req, address, tasks, runs });
      if (saver.kind === "skip") {
        return skipBecause(
          `translator: auto-translate skipped, because ${saver.because}`,
          saver.withdrawnPublishes
        );
      }

      const live =
        address.kind === "collection"
          ? await runs.findLiveForDocuments(address.collection, [address.id])
          : await runs.findLiveByDocument(storedKeyOf(address));
      const { admitted, busyDocuments } = admitWork({
        work: authorisedByTheSave(saver.tasks, saver.requester),
        inFlight: live.map((row) => ({ document: addressOfRun(row) })),
      });
      if (busyDocuments.length > 0) {
        return skipBecause(
          "translator: auto-translate skipped, because this document already has a translation run under way",
          saver.withdrawnPublishes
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
