import type { DocumentAddress } from "../../../core/domain/document-address/index";
import type { TranslationProvider } from "../../../core/domain/translation-providers/index";
import type { LanguageTable } from "../../../traversal/index";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap";
import type { TranslationFilter } from "../../../core/domain/selection/index";
import type { ListPolicy } from "../../../core/domain/row-pairing/index";
import type { ChainMember, Criteria } from "../../modules/translation-run/index";

export type TranslateDocumentInput = {
  document: DocumentAddress;
  sourceLng: string;
  targetLng: string;
  filters?: readonly TranslationFilter[];
  lists: ListPolicy;
  publishOnTranslation: boolean;
  stillAskedToPublish: () => Promise<boolean>;
  previousAttempts: number;
};

export type TranslateDocumentDeps = {
  readonly translationProvider: TranslationProvider;
  readonly schemaMap: CollectionSchemaMap;
  readonly walk?: LanguageTable;
  readonly modules?: readonly ChainMember[];
  readonly criteria?: Criteria;
  readonly providerCallConcurrency?: number;
};
