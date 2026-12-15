import type { CollectionConfig, Config, GlobalConfig } from "payload";

import { projectFieldsToFieldLike } from "../../../core/kernel/field-traversal/index";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap";

import type { ManagedDocument } from "./ManagedDocuments.types";
import { schemaKeyOf } from "./schemaKeyOf";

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
