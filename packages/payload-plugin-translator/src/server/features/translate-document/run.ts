import type { Payload } from "payload";

import { storedKeyOf } from "../../../core/domain/document-address/index";
import { TranslatorConfigError } from "../../../core/errors/index";
import type { FieldLike } from "../../../core/kernel/field-traversal/index";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap";
import type { RunTarget } from "../../modules/translation-run/index";
import type { TranslateDocumentInput } from "./TranslateDocument.types";
import type { ActingScope } from "../../shared/payload/RequestScope.shapes";
import { openTargetDocument, type TargetDocument } from "./targetDocument";
import { worldOfRegistered } from "../../shared/payload/worldOfCollection";
import { layerOf, type TargetLayer } from "./targetLayer";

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
