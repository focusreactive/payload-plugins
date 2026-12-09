import { z } from "zod";

import { runAsTool } from "../mcp/runAsTool.js";
import { TRANSLATOR_SKILL } from "../mcp/skill.js";
import { parseInput } from "../shared/index.js";
import type { TranslatorGuard } from "../shared/index.js";

import { CancelHandler } from "./cancel/handler.js";
import { CancelInputSchema, MAX_CANCEL_IDS } from "./cancel/model.js";
import { CancelByCollectionHandler } from "./cancel-by-collection/handler.js";
import { CancelByCollectionInputSchema } from "./cancel-by-collection/model.js";
import { EnqueueTranslationHandler } from "./enqueue-translation/handler.js";
import { EnqueueInputSchema } from "./enqueue-translation/model.js";
import { GetCollectionStatusHandler } from "./get-collection-status/handler.js";
import { GetCollectionStatusInputSchema } from "./get-collection-status/model.js";
import { GetDocumentStatusHandler } from "./get-document-status/handler.js";
import { GetDocumentStatusInputSchema } from "./get-document-status/model.js";
import { RunTranslationHandler } from "./run-translation/handler.js";
import { RunInputSchema } from "./run-translation/model.js";
import { DismissStalenessHandler } from "./staleness/dismissStaleness.handler.js";
import { GetDocumentStalenessHandler } from "./staleness/getDocumentStaleness.handler.js";
import { DismissStalenessInputSchema, GetDocumentStalenessInputSchema } from "./staleness/model.js";
import type { TranslationRoutesDeps } from "./registerTranslationRoutes.js";

const MAX_LOCALES = 50;
const MAX_ID_LENGTH = 256;
const MAX_CODE_LENGTH = 64;

const locale = z.string().min(1).max(MAX_CODE_LENGTH);
const documentId = z.union([z.string().min(1).max(MAX_ID_LENGTH), z.number().int()]);
const strategy = z.enum(["overwrite", "skip_existing"]).optional();

const asRecord = (raw: unknown) => (raw ?? {}) as Record<string, unknown>;

export function registerTranslationTools(
  guard: TranslatorGuard,
  deps: TranslationRoutesDeps
): void {
  const { access, taskRunnerFactory, settings, provenanceServiceFactory, collections } = deps;
  const { failedWindowMs, maxDocumentsPerRequest } = settings;
  const slugs = collections.map((collection) => collection.slug) as [string, ...string[]];
  const collection_slug = z.enum(slugs);
  const documents = z.array(documentId).min(1).max(maxDocumentsPerRequest);
  const targets = z.array(locale).min(1).max(MAX_LOCALES);

  const enqueue = new EnqueueTranslationHandler({
    access,
    taskRunnerFactory,
    maxDocumentsPerRequest,
    guard,
  }).handle;
  const run = new RunTranslationHandler({ access, taskRunnerFactory }).handle;
  const cancel = new CancelHandler({ access, taskRunnerFactory }).handle;
  const cancelByCollection = new CancelByCollectionHandler({
    access,
    taskRunnerFactory,
    guard,
  }).handle;
  const documentStatus = new GetDocumentStatusHandler({ access, taskRunnerFactory, guard }).handle;
  const collectionStatus = new GetCollectionStatusHandler({
    access,
    taskRunnerFactory,
    failedWindowMs,
    guard,
  }).handle;
  const stalenessConfig = { provenanceServiceFactory, guard };
  const staleness = new GetDocumentStalenessHandler(stalenessConfig).handle;
  const dismissStaleness = new DismissStalenessHandler(stalenessConfig).handle;

  const queued = (raw: unknown, flags: { publish: boolean }) => {
    const { collection_ids, ...rest } = asRecord(raw);
    return parseInput(EnqueueInputSchema, {
      ...rest,
      collection_id: collection_ids,
      select_all: false,
      publish_on_translation: flags.publish,
    });
  };

  guard.tool({
    name: "translateDocument",
    capability: "translate",
    description:
      "Queues the translation of one document from its source locale into target locales. It costs provider money. Read the translator skill first.",
    parameters: {
      collection_slug,
      collection_id: documentId,
      source_lng: locale,
      target_lng: targets,
      strategy,
    },
    input: (raw) => {
      const { collection_id, ...rest } = asRecord(raw);
      return queued(
        { ...rest, collection_ids: collection_id === undefined ? [] : [collection_id] },
        { publish: false }
      );
    },
    handler: (args) => runAsTool(guard, enqueue, args),
  });

  guard.tool({
    name: "translateInBulk",
    capability: "translateInBulk",
    description:
      "Queues the translation of several documents of one collection into target locales. It costs provider money in proportion to documents times locales: confirm the scope with the user first. Read the translator skill first.",
    parameters: {
      collection_slug,
      collection_ids: documents,
      source_lng: locale,
      target_lng: targets,
      strategy,
    },
    input: (raw) => queued(raw, { publish: false }),
    handler: (args) => runAsTool(guard, enqueue, args),
  });

  guard.tool({
    name: "translateAndPublish",
    capability: "publish",
    description:
      "Queues translations and publishes each target locale when its translation is done, so site visitors see it. Confirm with the user first. Read the translator skill first.",
    parameters: {
      collection_slug,
      collection_ids: documents,
      source_lng: locale,
      target_lng: targets,
      strategy,
    },
    input: (raw) => queued(raw, { publish: true }),
    handler: (args) => runAsTool(guard, enqueue, args),
  });

  guard.tool({
    name: "getDocumentStatus",
    capability: "translate",
    description: "Returns the latest translation job of a document for each target locale.",
    parameters: { collection_slug, collection_id: documentId },
    input: (raw) => parseInput(GetDocumentStatusInputSchema, raw),
    handler: (args) => runAsTool(guard, documentStatus, args),
  });

  guard.tool({
    name: "getCollectionStatus",
    capability: "translate",
    description:
      "Returns the translation jobs in flight and the recent failures across a collection.",
    parameters: { collection_slug },
    input: (raw) => parseInput(GetCollectionStatusInputSchema, raw),
    handler: (args) => runAsTool(guard, collectionStatus, args),
  });

  guard.tool({
    name: "getStaleness",
    capability: "translate",
    description:
      "Returns the target locales of a document whose translation is older than its source.",
    parameters: { collection_slug, collection_id: documentId },
    input: (raw) => parseInput(GetDocumentStalenessInputSchema, raw),
    handler: (args) => runAsTool(guard, staleness, args),
  });

  guard.tool({
    name: "dismissStaleness",
    capability: "translate",
    description:
      "Marks the stale translation of one target locale as acknowledged. Use it only when the user says the old translation is fine.",
    parameters: { collection_slug, collection_id: documentId, target_lng: locale },
    input: (raw) => parseInput(DismissStalenessInputSchema, raw),
    handler: (args) => runAsTool(guard, dismissStaleness, args),
  });

  guard.tool({
    name: "runJob",
    capability: "translate",
    description:
      "Runs a queued translation job now instead of waiting for the queue. It costs provider money.",
    parameters: { id: z.string().min(1).max(MAX_ID_LENGTH) },
    input: (raw) => parseInput(RunInputSchema, raw),
    handler: (args) => runAsTool(guard, run, args),
  });

  guard.tool({
    name: "cancelJobs",
    capability: "translate",
    description:
      "Cancels queued translation jobs by id. The user's own jobs, or any job for a holder of manage-jobs. A running job is not stopped.",
    parameters: { ids: z.array(z.string().min(1).max(MAX_ID_LENGTH)).min(1).max(MAX_CANCEL_IDS) },
    input: (raw) => parseInput(CancelInputSchema, raw),
    handler: (args) => runAsTool(guard, cancel, args),
  });

  guard.tool({
    name: "cancelCollectionJobs",
    capability: "translateInBulk",
    description:
      "Cancels every queued translation job of a collection that the user may cancel. Confirm with the user first.",
    parameters: { collection_slug },
    input: (raw) => parseInput(CancelByCollectionInputSchema, raw),
    handler: (args) => runAsTool(guard, cancelByCollection, args),
  });

  guard.skill(TRANSLATOR_SKILL);
}
