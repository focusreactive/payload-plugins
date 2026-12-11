import type { ConfigModifier } from "../../../types/ConfigModifier.js";
import type { TranslationLifecycleCallbacks } from "../../modules/lifecycle/index.js";
import {
  filtersFromStore,
  listsFromStore,
  addressOfRun,
  RunRecordMissing,
  type RunRecord,
  type RunRecordStoreFactory,
} from "../../modules/runs/index.js";
import type {
  TaskRunnerContext,
  TaskRunnerFactory,
  TaskRunnerProvider,
} from "../../modules/task-runner/index.js";
import { asRequester } from "../../shared/payload/RequestScope.shapes.js";

import { translateDocument } from "./translateDocument.js";
import type { TranslateDocumentDeps, TranslateDocumentInput } from "./TranslateDocument.types.js";
import { recordThenNotify } from "./recordThenNotify.js";
import { now, writeOrLog } from "./runRecordWrites.js";

type WireTranslateRunnerParams = {
  translation: TranslateDocumentDeps;
  runner: TaskRunnerProvider;
  lifecycle: TranslationLifecycleCallbacks;
  storeFactory: RunRecordStoreFactory;
};

const whatToTranslate = (
  row: RunRecord,
  previousAttempts: number,
  stillAskedToPublish: () => Promise<boolean>
): TranslateDocumentInput => {
  return {
    document: addressOfRun(row),
    sourceLng: row.sourceLng,
    targetLng: row.targetLng,
    filters: filtersFromStore(row.filters),
    lists: listsFromStore(row.lists),
    publishOnTranslation: row.publishOnTranslation,
    stillAskedToPublish,
    previousAttempts,
  };
};

const translateFromRecord = (
  translation: TranslateDocumentDeps,
  storeFactory: RunRecordStoreFactory
): TaskRunnerContext["handler"] => {
  return async (payload, input, scope) => {
    const asked = scope ?? {};
    const runs = storeFactory(payload, asked);
    const key = { handle: input.handle, targetLng: input.targetLng };
    const row = await runs.find(key);
    if (row === null) throw new RunRecordMissing(key.handle, key.targetLng);

    await writeOrLog(payload, asked, () =>
      runs.recordStarted(key, { startedAt: now(), attempts: input.previousAttempts + 1 })
    );

    const stillAskedToPublish = async () => (await runs.find(key))?.publishOnTranslation === true;

    await translateDocument(
      translation,
      payload,
      whatToTranslate(row, input.previousAttempts, stillAskedToPublish),
      { ...asked, requester: asRequester(row.requesterId, row.requesterCollection) }
    );
  };
};

export function wireTranslateRunner({
  translation,
  runner,
  lifecycle,
  storeFactory,
}: WireTranslateRunnerParams): {
  taskRunnerFactory: TaskRunnerFactory;
  configModifier: ConfigModifier;
} {
  const runnerContext: TaskRunnerContext = {
    handler: translateFromRecord(translation, storeFactory),
    report: recordThenNotify(lifecycle, storeFactory),
  };

  const taskRunnerFactory: TaskRunnerFactory = {
    create: (payload) => runner.create(payload, runnerContext),
    capabilities: runner.capabilities,
    report: runnerContext.report,
  };

  return { taskRunnerFactory, configModifier: runner.configure(runnerContext) };
}
