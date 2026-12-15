import type { PayloadRequest } from "payload";

import type { ConfigTimeContext, ProvenanceAccess } from "../modules/plugin-config/index";
import type { ModuleRoute } from "../modules/plugin-config/ModuleRoute.types";
import type { SourceFingerprinter } from "../../core/domain/content-projection/sourceFingerprinter";
import type { TranslatableTextPresence } from "../../core/domain/content-projection/holdsTranslatableText";
import type { ManagedDocuments } from "../shared/payload/ManagedDocuments.types";
import type { CollectionCanHoldText } from "./_lib/index";

import { createEnqueueListRoute, createEnqueueRoute } from "./enqueue-translation/index";
import { createRunRoute } from "./run-translation/index";
import { createCancelRoute } from "./cancel/index";
import { createGetDocumentStatusRoute } from "./get-document-status/index";
import { createGetCollectionStatusRoute } from "./get-collection-status/index";
import { createGetDocumentStateRoute } from "./get-document-state/index";
import { createGetListStateRoute } from "./get-list-state/index";
import { createGetViewDocumentsRoute } from "./get-view-documents/index";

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
