import type { PayloadRequest } from "payload";

import type { TranslatorAccess } from "../../../types/TranslatorAccess.types.js";
import type { ModuleRoute, RightReference } from "./ModuleRoute.types.js";
import type { ConfigModifier } from "../../../types/ConfigModifier.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";
import type { TranslationProvider } from "../../../core/domain/translation-providers/index.js";
import type { LanguageTable } from "../../../traversal/index.js";
import type { TaskRunnerFactory } from "../task-runner/index.js";
import type { RunRecordStoreFactory } from "../runs/index.js";
import type { DocumentStalenessFactory, ProvenanceStoreFactory } from "../provenance/index.js";
import type { TranslatorSettings } from "../../../settings.js";
import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";

export type ProvenanceAccess = {
  readonly storeFactory: ProvenanceStoreFactory;
  readonly stalenessFactory: DocumentStalenessFactory;
};

export type ConfigTimeContext = {
  readonly managed: ManagedDocuments;
  readonly settings: TranslatorSettings;
  readonly access: TranslatorAccess;
  readonly taskRunnerFactory: TaskRunnerFactory;
  readonly runRecordStoreFactory: RunRecordStoreFactory;
  readonly provenance?: ProvenanceAccess;
  readonly schemaMap: CollectionSchemaMap;
  readonly translationProvider: TranslationProvider;
  readonly walk: LanguageTable;
};

/**
 * @internal
 */
export interface ModuleContext {
  readonly settings: { readonly basePath: string };
  readonly collections: readonly string[];
  addRoute(route: ModuleRoute): void;
  rightCheck(right: RightReference): (req: PayloadRequest) => Promise<boolean>;
}

export interface BuiltInInternals extends ConfigTimeContext {
  addConfigModifier(modifier: ConfigModifier): void;
}
