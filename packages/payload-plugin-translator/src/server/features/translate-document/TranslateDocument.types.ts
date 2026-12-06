import type { CollectionSlug } from "payload";
import type { TranslationProvider } from "../../../core/domain/translation-providers/index.js";
import type { BlockLike } from "../../../core/kernel/field-traversal/index.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";
import type { ID } from "../../modules/task-runner/index.js";
import type { TranslationFilter } from "../../../core/domain/selection/index.js";
import type { ListPolicy } from "../../../core/domain/row-pairing/index.js";
import type { ChainMember, Criteria } from "../../modules/translation-run/index.js";

export type TranslateDocumentInput = {
  collection: CollectionSlug;
  collectionId: ID;
  sourceLng: string;
  targetLng: string;
  filters?: readonly TranslationFilter[];
  lists: ListPolicy;
  publishOnTranslation: boolean;
  previousAttempts: number;
};

export type TranslateDocumentDeps = {
  readonly translationProvider: TranslationProvider;
  readonly schemaMap: CollectionSchemaMap;
  readonly embeds?: readonly BlockLike[];
  readonly modules?: readonly ChainMember[];
  readonly criteria?: Criteria;
  readonly providerCallConcurrency?: number;
};
