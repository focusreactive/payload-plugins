import type { PayloadRequest } from "payload";

import type { TranslatorAccess } from "../../../types/TranslatorAccess.types";
import type { ModuleRoute, RightReference } from "./ModuleRoute.types";
import type { ConfigModifier } from "../../../types/ConfigModifier";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap";
import type { TranslationProvider } from "../../../core/domain/translation-providers/index";
import type { LanguageTable } from "../../../traversal/index";
import type { TaskRunnerFactory } from "../task-runner/index";
import type { RunRecordStoreFactory } from "../runs/index";
import type { DocumentStalenessFactory, ProvenanceStoreFactory } from "../provenance/index";
import type { TranslatorSettings } from "../../../settings";
import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types";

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
