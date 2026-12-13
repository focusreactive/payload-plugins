import type { VeEditorState } from "../../../shared/protocol";

import { withBlockFieldsOf } from "../../../shared/richText/blockNodes";
import { isEditorStateTree } from "../../../shared/richText/editorStateTree";
import { markTextLeaves } from "../../../shared/richText/markTextLeaves";
import { referencesIn } from "../../../shared/richText/references";
import { withRelatedDocumentsAsIds } from "../../../shared/richText/relatedIds";
import { withSavedNodeFieldsOf } from "../../../shared/richText/savedNodeFields";
import { META_KEY } from "../../../shared/shared";

export type OptimisticField = { fieldAddress: string; meta: unknown };

export const optimisticValueOf = (
  state: unknown,
  { fieldAddress, meta }: OptimisticField,
  base: unknown
): VeEditorState | null => {
  if (!isEditorStateTree(state)) return null;
  const references = referencesIn(base);
  const placed = withSavedNodeFieldsOf(
    withBlockFieldsOf(withRelatedDocumentsAsIds(state), base),
    base
  );
  const populated = references.populate(placed);
  markTextLeaves(populated, fieldAddress);
  return { ...references.withoutUnresolved(populated), [META_KEY]: meta };
};
