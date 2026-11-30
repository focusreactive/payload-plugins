import type { VeEditorState } from "../../shared/protocol.js";

import type { LengthOf, Point, TextPosition } from "./caret.js";

import { isEditableNode } from "../../shared/richText/editableNodes.js";
import { withoutMarker } from "../../shared/stegaText.js";
import { childrenOf, rootOf } from "../../shared/richText/editorNodes.js";
import { ACCENT_VAR, DEFAULT_ACCENT } from "../overlay/constants.js";
import { textPositionAtPoint } from "./caret.js";
import { DATA_VE_EDITING_ATTR } from "./textEditing.js";

export const DATA_VE_EDITED_ATTR = "data-ve-edited";

export const DATA_VE_OPAQUE_ATTR = "data-ve-opaque";

export const DATA_VE_EDIT_STARTING_ATTR = "data-ve-edit-starting";

export const DATA_VE_CARET_ON_ADDED_LINE_ATTR = "data-ve-caret-on-added-line";

export const DATA_VE_RENDERED_EMPTY_ATTR = "data-ve-rendered-empty";

const ADDED_LINE_BREAK_ATTR = "data-lexical-managed-linebreak";

const HIDDEN_ADDED_LINE = `:not([${DATA_VE_CARET_ON_ADDED_LINE_ATTR}]) > br:not([${ADDED_LINE_BREAK_ATTR}]) + br[${ADDED_LINE_BREAK_ATTR}]`;

const HIDDEN_LINE_OF_AN_EMPTY_BLOCK = `[${DATA_VE_RENDERED_EMPTY_ATTR}]:not([${DATA_VE_CARET_ON_ADDED_LINE_ATTR}]) > br[${ADDED_LINE_BREAK_ATTR}]:only-child`;

const HIDDEN_LINES = [HIDDEN_ADDED_LINE, HIDDEN_LINE_OF_AN_EMPTY_BLOCK].flatMap((line) => [
  `[${DATA_VE_EDITING_ATTR}] ${line}`,
  `[${DATA_VE_EDITED_ATTR}] ${line}`,
]);

export const ADDED_LINE_STYLE = `${HIDDEN_LINES.join(",")}{display:none !important}`;

const STARTING_STYLE_ID = "ve-rich-text-starting-style";
const STARTING_STYLE = `[${DATA_VE_EDIT_STARTING_ATTR}]{outline:2px dashed var(${ACCENT_VAR}, ${DEFAULT_ACCENT}) !important;outline-offset:2px !important;cursor:progress !important}`;

const STYLE_ATTR = "style";
const DIRECTION_ATTR = "dir";
const DISPLAY = "display";
const NOT_DISPLAYED = "none";
const IMPORTANT = "important";
const CARETS_OF_THE_EDITOR = "[data-lexical-cursor], [data-lexical-decorator-boundary]";
const EDITED_ELEMENT = `[${DATA_VE_EDITING_ATTR}]`;
const ATTRS_OF_AN_EDITOR = [
  DATA_VE_EDITING_ATTR,
  "contenteditable",
  "spellcheck",
  "role",
  "tabindex",
  "aria-multiline",
  "data-lexical-editor",
];

const TAGS_OF_A_NODE: ReadonlySet<string> = new Set([
  "P",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "UL",
  "OL",
  "BLOCKQUOTE",
]);

export type Twin = { root: HTMLElement; content: HTMLElement };

const hasTextOfItsOwn = (element: Element): boolean =>
  [...element.childNodes].some(
    (child) => child.nodeType === Node.TEXT_NODE && (child.textContent ?? "").trim() !== ""
  );

const onlyElementIn = (element: HTMLElement): HTMLElement | null => {
  const [only, ...others] = element.children;
  const isAlone = only instanceof HTMLElement && others.length === 0 && !hasTextOfItsOwn(element);
  return isAlone ? only : null;
};

const isRenderedNode = (element: Element): boolean =>
  TAGS_OF_A_NODE.has(element.tagName) || hasTextOfItsOwn(element);

const isEmpty = (element: Element): boolean =>
  element.children.length === 0 && !hasTextOfItsOwn(element);

const isTheOnlyNodeFixed = (state: VeEditorState): boolean => {
  const [first, ...others] = childrenOf(rootOf(state) ?? {});
  return first !== undefined && others.length === 0 && !isEditableNode(first);
};

const holdsNodes = (state: VeEditorState): boolean => childrenOf(rootOf(state) ?? {}).length > 0;

const chainOf = (shown: HTMLElement, state: VeEditorState): HTMLElement[] => {
  const chain = [shown];
  if (isTheOnlyNodeFixed(state)) return chain;
  for (let only = onlyElementIn(shown); only; only = onlyElementIn(only)) {
    if (isRenderedNode(only) || (holdsNodes(state) && isEmpty(only))) return chain;
    chain.push(only);
  }
  return chain;
};

export const contentOf = (shown: HTMLElement, state: VeEditorState): HTMLElement =>
  chainOf(shown, state).at(-1) ?? shown;

const emptyCopyOf = (element: HTMLElement): HTMLElement => {
  const copy = element.ownerDocument.createElement(element.tagName);
  copy.className = element.className;
  const direction = element.getAttribute(DIRECTION_ATTR);
  if (direction !== null) copy.setAttribute(DIRECTION_ATTR, direction);
  return copy;
};

export const twinOf = (wrapper: HTMLElement, state: VeEditorState): Twin => {
  const [root, ...inner] = chainOf(wrapper, state).map(emptyCopyOf) as [
    HTMLElement,
    ...HTMLElement[],
  ];
  let content = root;
  for (const copy of inner) {
    content.append(copy);
    content = copy;
  }
  return { content, root };
};

export const hide = (element: HTMLElement): (() => void) => {
  const display = element.style.getPropertyValue(DISPLAY);
  const priority = element.style.getPropertyPriority(DISPLAY);
  element.style.setProperty(DISPLAY, NOT_DISPLAYED, IMPORTANT);
  return () => {
    if (display === "") element.style.removeProperty(DISPLAY);
    else element.style.setProperty(DISPLAY, display, priority);
    if (element.getAttribute(STYLE_ATTR) === "") element.removeAttribute(STYLE_ATTR);
  };
};

export const showAsStarting = (wrapper: HTMLElement): (() => void) => {
  const doc = wrapper.ownerDocument;
  if (!doc.querySelector(`#${STARTING_STYLE_ID}`)) {
    const style = doc.createElement("style");
    style.id = STARTING_STYLE_ID;
    style.textContent = STARTING_STYLE;
    doc.head.append(style);
  }
  wrapper.setAttribute(DATA_VE_EDIT_STARTING_ATTR, "");
  return () => wrapper.removeAttribute(DATA_VE_EDIT_STARTING_ATTR);
};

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

export const editableTextsIn = (shown: HTMLElement, leaves: ReadonlySet<Text>): Text[] => {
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

export const rendersTheState = (
  wrapper: HTMLElement,
  state: VeEditorState,
  leaves: ReadonlySet<Text>
): boolean => {
  if ([...leaves].some((leaf) => wrapper.contains(leaf))) return true;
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

export const readOnlyCopyOf = (twin: HTMLElement): HTMLElement => {
  const copy = twin.cloneNode(true) as HTMLElement;
  const edited = copy.matches(EDITED_ELEMENT)
    ? copy
    : (copy.querySelector<HTMLElement>(EDITED_ELEMENT) ?? copy);
  for (const attr of ATTRS_OF_AN_EDITOR) edited.removeAttribute(attr);
  for (const caret of copy.querySelectorAll(CARETS_OF_THE_EDITOR)) caret.remove();
  for (const block of copy.querySelectorAll(`[${DATA_VE_CARET_ON_ADDED_LINE_ATTR}]`)) {
    block.removeAttribute(DATA_VE_CARET_ON_ADDED_LINE_ATTR);
  }
  copy.setAttribute(DATA_VE_EDITED_ATTR, "");
  return copy;
};
