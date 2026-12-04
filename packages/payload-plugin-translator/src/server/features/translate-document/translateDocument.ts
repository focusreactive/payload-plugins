import type { CollectionSlug, Payload } from "payload";

import type { TranslationProvider } from "../../../core/domain/translation-providers/index.js";
import type { BlockLike } from "../../../core/kernel/field-traversal/index.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";
import type { ID } from "../../modules/task-runner/index.js";
import type { TranslationFilter } from "../../../core/domain/selection/index.js";
import type { ChainMember, Criteria } from "../../modules/translation-run/index.js";
import type { RequestScope } from "../../shared/payload/RequestScope.shapes.js";
import { openRun } from "./run.js";
import type { Run } from "./run.js";
import { runModulesAfter, runModulesBefore } from "./runModules.js";
import { selectLeaves } from "./selectLeaves.js";
import { translationLanguages } from "../_lib/index.js";
import { translateOrWrap } from "./translateOrWrap.js";
import { reportRunOutcome } from "../_lib/index.js";

/**
 * What translating one locale needs to know. Assembled by the caller from the run's own record —
 * the runner knows only which run and which locale, so none of this reaches it.
 */
export type TranslateDocumentInput = {
  collection: CollectionSlug;
  collectionId: ID;
  sourceLng: string;
  targetLng: string;
  filters?: readonly TranslationFilter[];
  publishOnTranslation: boolean;
  previousAttempts: number;
};

export type TranslateDocumentDeps = {
  readonly translationProvider: TranslationProvider;
  readonly schemaMap: CollectionSchemaMap;
  /**
   * Every block that may be entered inside a rich text, projected at config-build time for the same
   * reason the schema map is. Optional because nothing reads it yet: the walk that will is build
   * step 3, and a required member would demand what no answer here depends on.
   */
  readonly embeds?: readonly BlockLike[];
  readonly modules?: readonly ChainMember[];
  readonly criteria?: Criteria;
  /**
   * How many provider calls this run may have in flight. Optional so the many test sites that
   * build these deps stay as they are; a run that does not say falls back to one call at a time.
   */
  readonly providerCallConcurrency?: number;
};

async function publishIfAsked(run: Run, asked: boolean): Promise<void> {
  if (!asked || run.layer.kind !== "drafts") return;
  await run.doc.publish(run.layer.publish);
}

/**
 * An empty `scope` is not neutral: with no `requester`, no rule is asked and both the read and the
 * write run with Payload's access checks off.
 */
export async function translateDocument(
  deps: TranslateDocumentDeps,
  payload: Payload,
  input: TranslateDocumentInput,
  scope: RequestScope
): Promise<void> {
  const modules = deps.modules ?? [];

  const walk = translationLanguages(deps.embeds);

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

  await publishIfAsked(run, input.publishOnTranslation);
}
