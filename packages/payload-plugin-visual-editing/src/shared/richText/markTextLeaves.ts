import { withMarker } from "../stegaText";
import { toRichTextNodeMarker } from "./nodeKey";
import { shapeOf } from "./shapeOf";
import { addressOf, forEachTextLeaf } from "./textLeaves";
import { rootOf } from "./editorNodes";

export const markTextLeaves = (editorState: unknown, fieldAddress: string): void => {
  const root = rootOf(editorState);
  const shape = shapeOf(editorState, fieldAddress);
  if (!root || shape === null) return;
  forEachTextLeaf(root, (leaf, indexes) => {
    if (leaf.text === "") return;
    leaf.text = withMarker(leaf.text, toRichTextNodeMarker(addressOf(indexes), shape));
  });
};
