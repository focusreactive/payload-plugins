import type { LiveRichTextField } from "../../shared/protocol";
import { type MetaInfo, isMetaInfo, META_KEY } from "../../shared/shared";

import { fieldKeyOfMarker } from "../../shared/fieldKey";
import { isRichTextNodeKey } from "../../shared/richText/nodeKey";
import { hasReferences } from "../../shared/richText/references";
import { shapeOf } from "../../shared/richText/shapeOf";
import { isPlainObject } from "../../shared/plainObject";
import { keyedFieldAddressOf, veDocumentOf } from "../../shared/veDocument";

export type LiveRichTextIdentity = {
  field: LiveRichTextField;
  shape: string;
  meta?: MetaInfo;
  hasReferences?: boolean;
};

export const liveRichTextOf = (value: unknown): LiveRichTextIdentity | null => {
  const meta = isPlainObject(value) ? value[META_KEY] : undefined;
  if (!isMetaInfo(meta) || meta.locale !== undefined) return null;

  const key = fieldKeyOfMarker(meta);
  if (key === null || isRichTextNodeKey(key)) return null;

  const field: LiveRichTextField = { ...veDocumentOf(meta), key };
  const shape = shapeOf(value, keyedFieldAddressOf(field));
  return shape === null ? null : { field, hasReferences: hasReferences(value), meta, shape };
};
