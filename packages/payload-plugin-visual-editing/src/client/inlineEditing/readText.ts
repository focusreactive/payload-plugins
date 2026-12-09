import type { VeEditorState } from "../../shared/protocol.js";
import type { LengthOf, Point, TextPosition } from "../caret.js";

import { isEditableNode } from "../../shared/richText/editableNodes.js";
import { childrenOf, rootOf } from "../../shared/richText/editorNodes.js";
import { withoutMarker } from "../../shared/stegaText.js";
import { textPositionAtPoint } from "../caret.js";
import { contentOf, DATA_VE_OPAQUE_ATTR } from "./richTextTwin.js";

const BLOCK_TAGS: ReadonlySet<string> = new Set([
  "ADDRESS",
  "ARTICLE",
  "ASIDE",
  "BLOCKQUOTE",
  "DIV",
  "DL",
  "FIGURE",
  "FOOTER",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "HEADER",
  "HR",
  "LI",
  "OL",
  "P",
  "PRE",
  "SECTION",
  "TABLE",
  "UL",
]);

const HIDDEN_FROM_READERS = '[aria-hidden="true"]';

const isBlockOrEdge = (node: ChildNode | null): boolean =>
  node === null || (node instanceof Element && BLOCK_TAGS.has(node.tagName));

const isBetweenBlocks = (text: Text): boolean =>
  text.data.trim() === "" && isBlockOrEdge(text.previousSibling) && isBlockOrEdge(text.nextSibling);

const isReadText = (text: Text): boolean =>
  text.parentElement?.closest(HIDDEN_FROM_READERS) === null && !isBetweenBlocks(text);

const editableTextsIn = (shown: HTMLElement, leaves: ReadonlySet<Text>): Text[] => {
  const walker = shown.ownerDocument.createTreeWalker(shown, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) {
    const text = walker.currentNode as Text;
    if (text.length > 0) texts.push(text);
  }
  const tracked = texts.filter((text) => leaves.has(text));
  if (tracked.length > 0) return tracked;
  return texts.filter(
    (text) => text.parentElement?.closest(`[${DATA_VE_OPAQUE_ATTR}]`) === null && isReadText(text)
  );
};

const ENDS_WITH_WHITESPACE = /\s$/u;

const blockOf = (text: Text): Element | null => {
  for (let element = text.parentElement; element; element = element.parentElement) {
    if (BLOCK_TAGS.has(element.tagName)) return element;
  }
  return text.parentElement;
};

const precedesOnlyTextHiddenFromReaders = (text: Text): boolean => {
  const block = blockOf(text);
  if (!block) return false;
  const walker = text.ownerDocument.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  walker.currentNode = text;
  let isHiddenTextAfter = false;
  while (walker.nextNode()) {
    const next = walker.currentNode as Text;
    if (next.data.trim() === "") continue;
    if (isReadText(next)) return false;
    isHiddenTextAfter = true;
  }
  return isHiddenTextAfter;
};

const readLengthOf: LengthOf = (text) =>
  ENDS_WITH_WHITESPACE.test(text.data) && precedesOnlyTextHiddenFromReaders(text)
    ? text.data.trimEnd().length
    : text.length;

export const readPositionAtPoint = (
  shown: HTMLElement,
  leaves: ReadonlySet<Text>,
  point: Point
): TextPosition | null =>
  textPositionAtPoint(shown.ownerDocument, editableTextsIn(shown, leaves), point, readLengthOf);

const ANY_WHITESPACE = /\s+/gu;

const TEXT_TYPE = "text";

const comparableOf = (text: string): string => withoutMarker(text).replaceAll(ANY_WHITESPACE, "");

type StateNode = Parameters<typeof isEditableNode>[0];

const holdsAFixedNode = (node: StateNode): boolean =>
  childrenOf(node).some((child) => !isEditableNode(child) || holdsAFixedNode(child));

const storedTextOf = (node: StateNode): string =>
  node.type === TEXT_TYPE && typeof node.text === "string"
    ? node.text
    : childrenOf(node).map(storedTextOf).join("");

const renderedTextOf = (block: Element): string => {
  const walker = block.ownerDocument.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let text = "";
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (isReadText(node)) text += node.data;
  }
  return comparableOf(text);
};

const isComparedByText = (node: StateNode): boolean =>
  isEditableNode(node) && !holdsAFixedNode(node) && comparableOf(storedTextOf(node)) !== "";

export const rendersTheState = (wrapper: HTMLElement, state: VeEditorState): boolean => {
  const root = rootOf(state);
  if (!root) return false;
  const content = contentOf(wrapper, state);
  const loose = [...content.childNodes].some(
    (node) => node instanceof Text && isReadText(node) && node.data.trim() !== ""
  );
  if (loose) return false;
  const blocks = [...content.children].map(renderedTextOf);
  let at = 0;
  let unmatched = 0;
  for (const node of childrenOf(root)) {
    if (!isComparedByText(node)) {
      unmatched += 1;
      continue;
    }
    const wanted = comparableOf(storedTextOf(node));
    const found = blocks.slice(at, at + unmatched + 1).indexOf(wanted);
    if (found < 0) return false;
    at += found + 1;
    unmatched = 0;
  }
  return blocks.length - at <= unmatched;
};
