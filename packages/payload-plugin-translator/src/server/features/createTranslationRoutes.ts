import type { CollectionSlug, PayloadRequest } from "payload";

import type { ConfigTimeContext, ProvenanceAccess } from "../modules/plugin-config/index.js";
import type { ModuleRoute } from "../modules/plugin-config/ModuleRoute.types.js";
import type { SourceFingerprinter } from "../../core/domain/content-projection/sourceFingerprinter.js";
import type { TranslatableTextPresence } from "../../core/domain/content-projection/holdsTranslatableText.js";
import type { ManagedDocuments } from "../shared/payload/ManagedDocuments.types.js";
import type { CollectionCanHoldText } from "./_lib/index.js";

import { createEnqueueListRoute, createEnqueueRoute } from "./enqueue-translation/index.js";
import { createRunRoute } from "./run-translation/index.js";
import { createCancelRoute } from "./cancel/index.js";
import { createGetDocumentStatusRoute } from "./get-document-status/index.js";
import { createGetCollectionStatusRoute } from "./get-collection-status/index.js";
import { createGetDocumentStateRoute } from "./get-document-state/index.js";
import { createGetListStateRoute } from "./get-list-state/index.js";
import { createGetViewDocumentsRoute } from "./get-view-documents/index.js";

export type TranslationRoutesDeps = Pick<
  ConfigTimeContext,
  "taskRunnerFactory" | "runRecordStoreFactory" | "settings" | "schemaMap"
> & {
  /** What a state read needs to say how a locale stands against its source. */
  state: { fingerprintOf: SourceFingerprinter; provenance?: ProvenanceAccess };
  holdsText: TranslatableTextPresence;
  canHoldText: CollectionCanHoldText;
  managed: ManagedDocuments;
  checks: {
    mayPublish(req: PayloadRequest): Promise<boolean>;
    mayTranslateInBulk(req: PayloadRequest): Promise<boolean>;
    mayManageJobs(req: PayloadRequest): Promise<boolean>;
  };
};

export function createTranslationRoutes({
  taskRunnerFactory,
  runRecordStoreFactory,
  managed,
  schemaMap,
  state,
  holdsText,
  canHoldText,
  checks,
  settings,
}: TranslationRoutesDeps): ModuleRoute[] {
  const { failedWindowMs, maxDocumentsPerRequest } = settings;
  const collectionConfig = { availableCollections: managed.collections };
  const { stop, run } = taskRunnerFactory.capabilities;
  const enqueueConfig = {
    managed,
    holdsText,
    canHoldText,
    mayPublish: checks.mayPublish,
    maxDocumentsPerRequest,
  };

  return [
    ...createEnqueueRoute(taskRunnerFactory, runRecordStoreFactory, enqueueConfig),
    createEnqueueListRoute(taskRunnerFactory, runRecordStoreFactory, {
      ...enqueueConfig,
      stalenessFactory: state.provenance?.stalenessFactory,
    }),
    ...(run
      ? createRunRoute(
          { managed, mayManageJobs: checks.mayManageJobs },
          taskRunnerFactory,
          runRecordStoreFactory
        )
      : []),
    ...(stop
      ? createCancelRoute(
          {
            managed,
            maxDocumentsPerRequest,
            mayTranslateInBulk: checks.mayTranslateInBulk,
            mayManageJobs: checks.mayManageJobs,
          },
          taskRunnerFactory,
          runRecordStoreFactory
        )
      : []),
    ...createGetDocumentStatusRoute({ managed }, runRecordStoreFactory),
    ...createGetDocumentStateRoute(
      {
        managed,
        schemaMap,
        failedWindowMs,
        holdsText,
        mayManageJobs: checks.mayManageJobs,
        ...state,
      },
      runRecordStoreFactory
    ),
    createGetCollectionStatusRoute({ ...collectionConfig, failedWindowMs }, runRecordStoreFactory),
    createGetListStateRoute(
      { ...collectionConfig, schemaMap, failedWindowMs, holdsText, ...state },
      runRecordStoreFactory
    ),
    createGetViewDocumentsRoute({ ...collectionConfig, maxDocumentsPerRequest }),
  ];
}
