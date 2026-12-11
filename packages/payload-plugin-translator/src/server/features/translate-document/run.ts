import type { Payload } from "payload";

import { storedKeyOf } from "../../../core/domain/document-address/index.js";
import { TranslatorConfigError } from "../../../core/errors/index.js";
import type { FieldLike } from "../../../core/kernel/field-traversal/index.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";
import type { RunTarget } from "../../modules/translation-run/index.js";
import type { TranslateDocumentInput } from "./TranslateDocument.types.js";
import type { ActingScope } from "../../shared/payload/RequestScope.shapes.js";
import { openTargetDocument } from "./targetDocument.js";
import type { TargetDocument } from "./targetDocument.js";
import { worldOfRegistered } from "../../shared/payload/worldOfCollection.js";
import { layerOf } from "./targetLayer.js";
import type { TargetLayer } from "./targetLayer.js";

export type Run = {
  readonly payload: Payload;
  readonly target: RunTarget;
  readonly scope: ActingScope;
  readonly schema: FieldLike[];
  readonly layer: TargetLayer;
  readonly doc: TargetDocument;
};

export async function openRun(args: {
  payload: Payload;
  taskInput: Pick<TranslateDocumentInput, "document" | "sourceLng" | "targetLng">;
  scope: ActingScope;
  schemaMap: CollectionSchemaMap;
}): Promise<Run> {
  const { payload, taskInput, scope, schemaMap } = args;

  const { slug } = storedKeyOf(taskInput.document);
  const schema = schemaMap.get(slug);
  if (!schema) {
    throw new TranslatorConfigError(`Collection "${slug}" not found in schemaMap`);
  }

  const layer = layerOf(worldOfRegistered(payload, taskInput.document), taskInput.targetLng);
  const target = {
    document: taskInput.document,
    sourceLocale: taskInput.sourceLng,
    targetLocale: taskInput.targetLng,
  };

  return {
    payload,
    target,
    scope,
    schema,
    layer,
    doc: await openTargetDocument({ payload, target, scope }),
  };
}
