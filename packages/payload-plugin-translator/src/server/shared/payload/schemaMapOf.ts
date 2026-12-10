import type { CollectionConfig, Config, GlobalConfig } from "payload";

import { projectFieldsToFieldLike } from "../../../core/kernel/field-traversal/index.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";

import type { ManagedDocument } from "./ManagedDocuments.types.js";
import { schemaKeyOf } from "./schemaKeyOf.js";

export const schemaMapOf = (
  documents: readonly ManagedDocument<CollectionConfig, GlobalConfig>[],
  blocks: Config["blocks"]
): CollectionSchemaMap => {
  return new Map(
    documents.map((entry) => [
      schemaKeyOf(entry),
      projectFieldsToFieldLike(entry.config.fields, blocks),
    ])
  );
};
