import type { Payload } from "payload";

import type { ActingScope } from "../../shared/payload/RequestScope.shapes.js";
import { openRun, type Run } from "./run.js";
import { runModulesAfter, runModulesBefore } from "./runModules.js";
import { selectLeaves } from "./selectLeaves.js";
import { translationLanguages, reportRunOutcome } from "../_lib/index.js";
import { translateOrWrap } from "./translateOrWrap.js";
import type { TranslateDocumentInput, TranslateDocumentDeps } from "./TranslateDocument.types.js";

async function publishIfAsked(run: Run, input: TranslateDocumentInput): Promise<void> {
  if (!input.publishOnTranslation || run.layer.kind !== "drafts") return;
  if (!(await input.stillAskedToPublish())) return;
  await run.doc.publish(run.layer.publish);
}

export async function translateDocument(
  deps: TranslateDocumentDeps,
  payload: Payload,
  input: TranslateDocumentInput,
  scope: ActingScope
): Promise<void> {
  const modules = deps.modules ?? [];

  const walk = deps.walk ?? translationLanguages();

  const run = await openRun({ payload, taskInput: input, scope, schemaMap: deps.schemaMap });
  const source = await run.doc.readSourceIfAllowed();

  const owed = await selectLeaves({
    run,
    criteria: deps.criteria ?? {},
    filters: input.filters ?? [],
    source,
    walk,
  });
  const joined = await runModulesBefore({
    modules,
    run,
    source,
    previousAttempts: input.previousAttempts,
  });
  const translated = await translateOrWrap({
    run,
    translationProvider: deps.translationProvider,
    source,
    selection: owed.addresses,
    lists: input.lists,
    walk,
    concurrency: deps.providerCallConcurrency ?? 1,
  });

  if (translated.sent) {
    reportRunOutcome(run.payload.logger, run.target, translated);
    await run.doc.saveTranslation(translated.translatedData, run.layer.write);
    await runModulesAfter({
      modules,
      run,
      moduleState: joined.moduleState,
      leaves: translated.leaves,
    });
  } else {
    reportRunOutcome(run.payload.logger, run.target, {
      sent: false,
      because: owed.emptyBecause ?? "collector-sent-nothing",
    });
  }

  await publishIfAsked(run, input);
}
