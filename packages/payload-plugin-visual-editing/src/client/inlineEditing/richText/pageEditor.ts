import type {
  EditorState,
  EditorThemeClasses,
  ElementNode,
  LexicalEditor,
  LexicalNode,
  PointType,
  RangeSelection,
  TextNode as TextNodeOfLexical,
} from "lexical";

import { createEmptyHistoryState, registerHistory } from "@lexical/history";
import {
  $insertList,
  $isListItemNode,
  $isListNode,
  ListItemNode,
  ListNode,
  registerList,
} from "@lexical/list";
import type { HeadingTagType } from "@lexical/rich-text";

import {
  $createHeadingNode,
  $createQuoteNode,
  $isHeadingNode,
  $isQuoteNode,
  HeadingNode,
  QuoteNode,
  registerRichText,
} from "@lexical/rich-text";
import { $isAtEdgeOfElement, $setBlocksType, createDOMRange } from "@lexical/selection";
import { $findMatchingParent, $getNearestNodeOfType, mergeRegister } from "@lexical/utils";
import {
  $addUpdateTag,
  $createNodeSelection,
  $createParagraphNode,
  $getNearestNodeFromDOMNode,
  $getNodeByKey,
  $getRoot,
  $getSelection,
  $isDecoratorNode,
  $isElementNode,
  $isLineBreakNode,
  $isNodeSelection,
  $isParagraphNode,
  $isRangeSelection,
  $isRootOrShadowRoot,
  $isTextNode,
  $setSelection,
  CLICK_COMMAND,
  COMMAND_PRIORITY_CRITICAL,
  COMMAND_PRIORITY_HIGH,
  CONTROLLED_TEXT_INSERTION_COMMAND,
  createEditor,
  CUT_COMMAND,
  DELETE_CHARACTER_COMMAND,
  DELETE_LINE_COMMAND,
  DELETE_WORD_COMMAND,
  FORMAT_TEXT_COMMAND,
  HISTORIC_TAG,
  HISTORY_MERGE_TAG,
  INSERT_LINE_BREAK_COMMAND,
  INSERT_PARAGRAPH_COMMAND,
  KEY_BACKSPACE_COMMAND,
  KEY_DELETE_COMMAND,
  KEY_DOWN_COMMAND,
  KEY_ESCAPE_COMMAND,
  ParagraphNode,
  PASTE_COMMAND,
  REMOVE_TEXT_COMMAND,
  TEXT_TYPE_TO_FORMAT,
  TextNode,
} from "lexical";

import type { VeEditorState } from "../../../shared/protocol.js";
import type { EditorNode } from "../../../shared/richText/editorNodes.js";
import type { VeRichTextFormats } from "../../../shared/richText/formats.js";
import type { TextPosition } from "../../caret.js";
import type { BlockType, ShownFormats, ShownLink, TextFormat } from "./formatting.js";

import { DATA_VE_CARET_ON_ADDED_LINE_ATTR, DATA_VE_RENDERED_EMPTY_ATTR } from "../richTextTwin.js";

import { forEachEditableNode } from "../../../shared/richText/editableNodes.js";
import { rootOf } from "../../../shared/richText/editorNodes.js";
import { BULLET_LIST, NUMBERED_LIST } from "../../../shared/richText/formats.js";
import { stateForEditor, stateOfEditor } from "./editableState.js";
import {
  isHeadingType,
  isListType,
  NO_TEXT_FORMATS,
  PARAGRAPH,
  QUOTE,
  TEXT_FORMATS,
} from "./formatting.js";
import {
  $isOpaqueNode,
  DATA_VE_OPAQUE_ATTR,
  DATA_VE_OPAQUE_SELECTED_ATTR,
  OpaqueNode,
  showAs,
} from "./opaqueNode.js";
import { PageAutoLinkNode } from "./pageAutoLinkNode.js";
import { PageLinkNode } from "./pageLinkNode.js";
import { $linkAround, $removeLinks, $setLink, $unwrapLink } from "./pageLinks.js";

export type EditorSelection = { formats: ShownFormats; hasText: boolean; hasRange: boolean };

export type PageEditorEvents = {
  onChange(state: VeEditorState): void;
  onSelection(selection: EditorSelection): void;
  onCancel(): void;
  onLinkKey(): void;
  onToolbarKey(): boolean;
  onError(): void;
};

export interface PageEditor {
  state(): VeEditorState;
  toggleFormat(format: TextFormat): void;
  setBlockType(type: BlockType): void;
  setLink(link: ShownLink | null): void;
  placeCaret(position: TextPosition | null): void;
  restoreSelection(): void;
  shownSelection(): EditorSelection;
  selectionRect(): DOMRect | null;
  linkElement(): HTMLElement | null;
  blocksToChange(): HTMLElement[];
  destroy(): void;
}

export type RenderedLines = {
  collapsesSpaces: boolean;
  breaking: ReadonlyMap<string, string>;
};

export type RenderedLook = {
  theme: EditorThemeClasses;
  style?: string;
  lines?: RenderedLines;
  fixedNodes: readonly (HTMLElement | null)[] | null;
  emptyNodes?: readonly boolean[] | null;
};

export const ITALIC_CLASS = "ve-rich-text-italic";
export const UNDERLINE_CLASS = "ve-rich-text-underline";
export const STRIKETHROUGH_CLASS = "ve-rich-text-strikethrough";
export const UNDERLINE_STRIKETHROUGH_CLASS = "ve-rich-text-underline-strikethrough";

const NAMESPACE = "visual-editing";
const HISTORY_MERGE_PAUSE_MS = 1000;
const OPAQUE_REMOVAL_TAG = "ve-opaque-removal";
const PLACEHOLDER = `[${DATA_VE_OPAQUE_ATTR}]`;
const DIRECTION_ATTR = "dir";
const WITH_A_DIRECTION = `[${DIRECTION_ATTR}]`;
const LINK_KEY = "k";
const TOOLBAR_KEY = "F10";
const PLAIN_TEXT = "text/plain";
const NO_FORMATS: ShownFormats = { block: null, link: null, textFormats: NO_TEXT_FORMATS };

const NO_SELECTION: EditorSelection = { formats: NO_FORMATS, hasRange: false, hasText: false };

const $blockTypeOf = (block: ElementNode): BlockType | null => {
  if ($isListItemNode(block)) {
    const listType = $getNearestNodeOfType(block, ListNode)?.getListType() ?? "";
    return isListType(listType) ? listType : null;
  }
  if ($isHeadingNode(block)) return block.getTag();
  if ($isQuoteNode(block)) return QUOTE;
  return $isParagraphNode(block) ? PARAGRAPH : null;
};

const $isBlock = (node: LexicalNode): node is ElementNode =>
  $isElementNode(node) && !node.isInline() && !$isRootOrShadowRoot(node) && !$isListNode(node);

const $blockAround = (node: LexicalNode): ElementNode | null => {
  const block = $findMatchingParent(node, $isBlock);
  return block && $isBlock(block) ? block : null;
};

const $focusBlockLeftOut = (selection: RangeSelection): ElementNode | null => {
  const { anchor, focus } = selection;
  const focusBlock = $blockAround(focus.getNode());
  if (!focusBlock || focusBlock.is($blockAround(anchor.getNode()))) return null;
  const focused = focus.getNode();
  if ($isElementNode(focused) && focused.isEmpty()) return null;
  const edge = selection.isBackward() ? "next" : "previous";
  return $isAtEdgeOfElement(focus, focusBlock, edge) ? focusBlock : null;
};

const $blocksOf = (selection: RangeSelection): ElementNode[] => {
  const leftOut = $focusBlockLeftOut(selection);
  const blocks = new Map<string, ElementNode>();
  for (const node of selection.getNodes()) {
    const block = $blockAround(node);
    if (block && !block.is(leftOut)) blocks.set(block.getKey(), block);
  }
  return [...blocks.values()];
};

const $sharedBlockTypeOf = (selection: RangeSelection): BlockType | null => {
  const types = new Set($blocksOf(selection).map($blockTypeOf));
  const [only] = types;
  return types.size === 1 && only !== undefined ? only : null;
};

const $linkNodeOf = (selection: RangeSelection): PageLinkNode | null => {
  for (const node of selection.getNodes()) {
    const link = $linkAround(node);
    if (link) return link;
  }
  return null;
};

const $linkOf = (selection: RangeSelection): ShownLink | null => {
  const link = $linkNodeOf(selection);
  return link && { newTab: link.opensInNewTab(), url: link.getUrl() };
};

const $firstSelectedText = (selection: RangeSelection): TextNodeOfLexical | null => {
  const [first, second] = selection.getNodes().filter($isTextNode);
  if (!first) return null;
  const start = selection.isBackward() ? selection.focus : selection.anchor;
  const startsAfterFirst =
    start.key === first.getKey() && start.offset === first.getTextContentSize();
  return startsAfterFirst && second ? second : first;
};

const $hasFormat = (selection: RangeSelection, format: TextFormat): boolean => {
  const first = selection.isCollapsed() ? null : $firstSelectedText(selection);
  return first ? first.hasFormat(format) : selection.hasFormat(format);
};

const $formatsOf = (selection: RangeSelection): ShownFormats => ({
  block: $sharedBlockTypeOf(selection),
  link: $linkOf(selection),
  textFormats: Object.fromEntries(
    TEXT_FORMATS.map((format) => [format, $hasFormat(selection, format)])
  ) as Record<TextFormat, boolean>,
});

const LINE_BREAKS = /\n/gu;

const $holdsText = (selection: RangeSelection): boolean =>
  !selection.isCollapsed() &&
  selection.getTextContent().replace(LINE_BREAKS, "") !== "" &&
  selection.getNodes().some($isTextNode);

const $shownSelectionOf = (editor: LexicalEditor): EditorSelection => {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return NO_SELECTION;
  return {
    formats: $formatsOf(selection),
    hasRange: true,
    hasText: !editor.isComposing() && $holdsText(selection),
  };
};

const $setBlockType = (selection: RangeSelection, type: BlockType): void => {
  if (isListType(type)) $insertList(type);
  else if (isHeadingType(type)) $setBlocksType(selection, () => $createHeadingNode(type));
  else if (type === QUOTE) $setBlocksType(selection, () => $createQuoteNode());
  else $setBlocksType(selection, () => $createParagraphNode());
};

const $rangeRectOf = (editor: LexicalEditor, selection: RangeSelection): DOMRect | null => {
  const { anchor, focus } = selection;
  const range = createDOMRange(
    editor,
    anchor.getNode(),
    anchor.offset,
    focus.getNode(),
    focus.offset
  );
  return range?.getBoundingClientRect() ?? null;
};

const $isAtEdge = (point: PointType, node: LexicalNode, isBackward: boolean): boolean => {
  if ($isTextNode(node)) {
    return isBackward ? point.offset === 0 : point.offset === node.getTextContentSize();
  }
  if (!$isElementNode(node)) return true;
  return isBackward ? point.offset === 0 : point.offset === node.getChildrenSize();
};

const $childBeside = (point: PointType, node: LexicalNode, isBackward: boolean) =>
  $isElementNode(node) ? node.getChildAtIndex(isBackward ? point.offset - 1 : point.offset) : null;

const $edgeOf = (node: LexicalNode, isBackward: boolean): LexicalNode => {
  if (!$isElementNode(node)) return node;
  return (isBackward ? node.getLastDescendant() : node.getFirstDescendant()) ?? node;
};

const $nodeBeside = (point: PointType, isBackward: boolean): LexicalNode | null => {
  const node = point.getNode();
  const child = $childBeside(point, node, isBackward);
  if (child) return $edgeOf(child, isBackward);
  if (!$isAtEdge(point, node, isBackward)) return null;
  for (
    let ancestor: LexicalNode | null = node;
    ancestor && !$isRootOrShadowRoot(ancestor);
    ancestor = ancestor.getParent()
  ) {
    const sibling = isBackward ? ancestor.getPreviousSibling() : ancestor.getNextSibling();
    if (sibling) return $edgeOf(sibling, isBackward);
  }
  return null;
};

const $holdsOpaqueNode = (selection: RangeSelection): boolean =>
  !selection.isCollapsed() && selection.getNodes().some($isOpaqueNode);

const $removeTextAroundOpaqueNodes = (): boolean => {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !$holdsOpaqueNode(selection)) return false;
  for (const node of selection.extract()) {
    if ($isTextNode(node) || $isLineBreakNode(node)) node.remove(true);
  }
  const collapsed = $getSelection();
  if ($isRangeSelection(collapsed)) {
    const { key, offset, type } = collapsed.anchor;
    collapsed.focus.set(key, offset, type);
  }
  return true;
};

const $startParagraphIfEmpty = (): void => {
  const root = $getRoot();
  if (root.isEmpty()) root.append($createParagraphNode());
};

const $selectedOpaqueNodes = (): OpaqueNode[] => {
  const selection = $getSelection();
  return $isNodeSelection(selection) ? selection.getNodes().filter($isOpaqueNode) : [];
};

const $selectOpaqueNode = (node: OpaqueNode): void => {
  const selection = $createNodeSelection();
  selection.add(node.getKey());
  $setSelection(selection);
};

const $removeEmptyBlockOf = (point: PointType): void => {
  const block = point.getNode();
  if ($isElementNode(block) && block.isEmpty() && $isRootOrShadowRoot(block.getParent())) {
    block.remove();
  }
};

const $selectOpaqueNodeBeside = (isBackward: boolean): boolean => {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false;
  const beside = $nodeBeside(selection.anchor, isBackward);
  if (!$isOpaqueNode(beside)) return false;
  $removeEmptyBlockOf(selection.anchor);
  $selectOpaqueNode(beside);
  return true;
};

const $removeOpaqueNode = (node: OpaqueNode): void => {
  const before = node.getPreviousSibling();
  const after = node.getNextSibling();
  const parent = node.getParent();
  node.remove(true);
  $startParagraphIfEmpty();
  if (before) before.selectEnd();
  else if (after) after.selectStart();
  else (parent?.isAttached() ? parent : $getRoot()).selectStart();
};

const $removeSelectedOpaqueNodes = (): boolean => {
  const selected = $selectedOpaqueNodes();
  if (selected.length === 0) return false;
  $addUpdateTag(OPAQUE_REMOVAL_TAG);
  for (const node of selected) $removeOpaqueNode(node);
  return true;
};

const $deleteAroundOpaqueNodes = (isBackward: boolean, event: Event | null): boolean => {
  const isHandled =
    $removeSelectedOpaqueNodes() ||
    $selectOpaqueNodeBeside(isBackward) ||
    $removeTextAroundOpaqueNodes();
  if (isHandled) event?.preventDefault();
  return isHandled;
};

const $selectClickedOpaqueNode = (event: MouseEvent): boolean => {
  const placeholder = event.target instanceof Element ? event.target.closest(PLACEHOLDER) : null;
  const node = placeholder && $getNearestNodeFromDOMNode(placeholder);
  if (!$isOpaqueNode(node)) return false;
  event.preventDefault();
  $selectOpaqueNode(node);
  return true;
};

const $cutAroundOpaqueNodes = (event: ClipboardEvent | KeyboardEvent | null): boolean => {
  const selection = $getSelection();
  if ($selectedOpaqueNodes().length > 0) {
    event?.preventDefault();
    return true;
  }
  if (!$isRangeSelection(selection) || !$holdsOpaqueNode(selection)) return false;
  if (event && "clipboardData" in event) {
    event.clipboardData?.setData(PLAIN_TEXT, selection.getTextContent());
  }
  event?.preventDefault();
  return $removeTextAroundOpaqueNodes();
};

const $insertAroundOpaqueNodes = (): boolean => {
  $removeTextAroundOpaqueNodes();
  return false;
};

const $selectedOpaqueKeys = (): string[] => $selectedOpaqueNodes().map((node) => node.getKey());

const $opaqueNodesIn = (node: LexicalNode): EditorNode[] => {
  if ($isOpaqueNode(node)) return [node.__kept];
  return $isElementNode(node) ? node.getChildren().flatMap($opaqueNodesIn) : [];
};

const $keptNodes = (): EditorNode[] => $opaqueNodesIn($getRoot());

const isSameSequence = (one: readonly EditorNode[], other: readonly EditorNode[]): boolean =>
  one.length === other.length && one.every((kept, position) => kept === other[position]);

const isPartOfSequence = (part: readonly EditorNode[], whole: readonly EditorNode[]): boolean => {
  let next = 0;
  for (const kept of part) {
    const found = whole.indexOf(kept, next);
    if (found === -1) return false;
    next = found + 1;
  }
  return true;
};

const $asParagraph = (block: ElementNode): void => {
  block.replace($createParagraphNode(), true);
};

const $asParagraphs = (list: ListNode): void => {
  for (const item of list.getChildren()) {
    const paragraph = $createParagraphNode();
    const children = $isElementNode(item) ? item.getChildren() : [];
    for (const child of children) {
      if ($isListNode(child)) list.insertBefore(child);
      else paragraph.append(child);
    }
    if (!paragraph.isEmpty()) list.insertBefore(paragraph);
  }
  list.remove();
};

const stylesIn = (state: VeEditorState): Set<string> => {
  const styles = new Set<string>();
  forEachEditableNode(state, ({ style, textStyle }) => {
    for (const held of [style, textStyle]) {
      if (typeof held === "string") styles.add(held);
    }
  });
  return styles;
};

const isLinkKey = (event: KeyboardEvent): boolean =>
  event.key.toLowerCase() === LINK_KEY && (event.metaKey || event.ctrlKey) && !event.altKey;

const isToolbarKey = (event: KeyboardEvent): boolean =>
  event.key === TOOLBAR_KEY && event.altKey && !event.metaKey && !event.ctrlKey;

const hasContent = (state: VeEditorState): boolean => {
  const root = rootOf(state);
  return root !== null && Array.isArray(root.children) && root.children.length > 0;
};

const $positionOf = ({ isAtStart, offset }: TextPosition): [TextNodeOfLexical, number] | null => {
  let before = 0;
  let found: [TextNodeOfLexical, number] | null = null;
  for (const node of $getRoot().getAllTextNodes()) {
    const size = node.getTextContentSize();
    if (isAtStart && before === offset && size > 0) return [node, 0];
    if (!found && offset >= before && offset <= before + size) found = [node, offset - before];
    if (found && !isAtStart) return found;
    before += size;
  }
  return found;
};

const $placeCaret = (position: TextPosition | null): void => {
  const found = position && $positionOf(position);
  if (found) found[0].select(found[1], found[1]);
  else $getRoot().selectEnd();
};

const $showFixedNodesAs = (elements: readonly (HTMLElement | null)[]): void => {
  const topLevel = $getRoot().getChildren();
  if (topLevel.length !== elements.length) return;
  for (const [position, node] of topLevel.entries()) {
    const element = elements[position];
    if ($isOpaqueNode(node) && element) showAs(node.__kept, element);
  }
};

const $markTheEmptyAsRendered = (editor: LexicalEditor, emptyNodes: readonly boolean[]): void => {
  const topLevel = $getRoot().getChildren();
  if (topLevel.length !== emptyNodes.length) return;
  for (const [position, node] of topLevel.entries()) {
    if (emptyNodes[position]) {
      editor.getElementByKey(node.getKey())?.setAttribute(DATA_VE_RENDERED_EMPTY_ATTR, "");
    }
  }
};

const COLLAPSIBLE_SPACE = /[\t\n\f\r ]/u;
const CODE_FORMAT = "code";

type ShownText = { node: TextNodeOfLexical; kept: boolean[] };

const $shownTexts = (): ShownText[] => {
  const shown: ShownText[] = [];
  let isAfterSpace = true;
  let trailing: ShownText | null = null;
  const endLine = () => {
    if (trailing) trailing.kept[trailing.kept.lastIndexOf(true)] = false;
    trailing = null;
    isAfterSpace = true;
  };
  const showContent = () => {
    trailing = null;
    isAfterSpace = false;
  };
  const showText = (node: TextNodeOfLexical) => {
    const text = node.getTextContent();
    const entry: ShownText = { kept: [], node };
    shown.push(entry);
    if (node.hasFormat(CODE_FORMAT)) {
      entry.kept = Array.from({ length: text.length }, () => true);
      if (text.length > 0) showContent();
      return;
    }
    for (const char of text.split("")) {
      const isSpace = COLLAPSIBLE_SPACE.test(char);
      const isKept = !isSpace || !isAfterSpace;
      entry.kept.push(isKept);
      if (isKept && isSpace) {
        trailing = entry;
        isAfterSpace = true;
      } else if (isKept) {
        showContent();
      }
    }
  };
  const walk = (parent: ElementNode) => {
    for (const child of parent.getChildren()) {
      if ($isTextNode(child)) showText(child);
      else if ($isLineBreakNode(child)) endLine();
      else if ($isElementNode(child) && child.isInline()) walk(child);
      else if ($isElementNode(child)) {
        endLine();
        walk(child);
        endLine();
      } else if ($isDecoratorNode(child)) showContent();
    }
  };
  walk($getRoot());
  endLine();
  return shown;
};

const $collapseSpaces = (): ShownText[] => {
  const shown = $shownTexts();
  for (const { kept, node } of shown) {
    if (kept.includes(false)) {
      const text = node.getTextContent();
      node.setTextContent(
        text
          .split("")
          .filter((_, index) => kept[index])
          .join("")
      );
    }
  }
  return shown;
};

const shownOffsetOf = (shown: readonly ShownText[], offset: number): number => {
  let before = 0;
  let shownBefore = 0;
  for (const { kept } of shown) {
    if (offset <= before + kept.length) {
      return shownBefore + kept.slice(0, offset - before).filter(Boolean).length;
    }
    before += kept.length;
    shownBefore += kept.filter(Boolean).length;
  }
  return shown.length === 0 ? offset : shownBefore;
};

const showLinesAsRendered = (twin: HTMLElement, lines: RenderedLines | undefined): void => {
  for (const [name, value] of lines?.breaking ?? []) twin.style.setProperty(name, value);
};

const isCopyOfTheSite = (element: Element): boolean => element.closest(PLACEHOLDER) !== null;

const keepDirectionOfTheSite = (twin: HTMLElement): (() => void) => {
  const direction = twin.getAttribute(DIRECTION_ATTR);
  return () => {
    if (direction === null) twin.removeAttribute(DIRECTION_ATTR);
    else twin.setAttribute(DIRECTION_ATTR, direction);
    for (const element of twin.querySelectorAll(WITH_A_DIRECTION)) {
      if (!isCopyOfTheSite(element)) element.removeAttribute(DIRECTION_ATTR);
    }
  };
};

const loadState = (editor: LexicalEditor, state: VeEditorState): void => {
  if (hasContent(state)) {
    editor.setEditorState(editor.parseEditorState(JSON.stringify(stateForEditor(state))));
  }
  editor.update($startParagraphIfEmpty, { discrete: true });
};

type BlockShortcut = {
  typed: RegExp;
  isAllowed(formats: VeRichTextFormats, typed: string): boolean;
  $apply(selection: RangeSelection, typed: string): void;
};

const headingTagOf = (typed: string): HeadingTagType => `h${typed.trim().length}` as HeadingTagType;

const BLOCK_SHORTCUTS: readonly BlockShortcut[] = [
  {
    $apply: (selection, typed) =>
      $setBlocksType(selection, () => $createHeadingNode(headingTagOf(typed))),
    isAllowed: ({ headings }, typed) => headings.includes(headingTagOf(typed)),
    typed: /^#{1,6} $/u,
  },
  {
    $apply: () => $insertList(BULLET_LIST),
    isAllowed: ({ lists }) => lists.includes(BULLET_LIST),
    typed: /^[-*+] $/u,
  },
  {
    $apply: () => $insertList(NUMBERED_LIST),
    isAllowed: ({ lists }) => lists.includes(NUMBERED_LIST),
    typed: /^1\. $/u,
  },
  {
    $apply: (selection) => $setBlocksType(selection, () => $createQuoteNode()),
    isAllowed: ({ hasQuotes }) => hasQuotes,
    typed: /^> $/u,
  },
];

const $typedAtTheStartOfAParagraph = (text: TextNodeOfLexical): string | null => {
  const paragraph = text.getParent();
  if (!$isParagraphNode(paragraph) || text.getPreviousSibling() !== null) return null;
  if (!$isRootOrShadowRoot(paragraph.getParent())) return null;
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return null;
  if (selection.anchor.key !== text.getKey()) return null;
  return text.getTextContent().slice(0, selection.anchor.offset);
};

const $applyBlockShortcut = (text: TextNodeOfLexical, formats: VeRichTextFormats): void => {
  const typed = $typedAtTheStartOfAParagraph(text);
  const shortcut =
    typed === null
      ? undefined
      : BLOCK_SHORTCUTS.find((known) => known.typed.test(typed) && known.isAllowed(formats, typed));
  if (typed === null || !shortcut) return;
  const rest = text.getTextContent().slice(typed.length);
  const paragraph = text.getParentOrThrow();
  if (rest === "") {
    text.remove();
    paragraph.select(0, 0);
  } else {
    text.setTextContent(rest);
    text.select(0, 0);
  }
  const selection = $getSelection();
  if ($isRangeSelection(selection)) shortcut.$apply(selection, typed);
};

const CODE_TEXT_FORMAT = TEXT_TYPE_TO_FORMAT.code ?? 0;

const TYPED_INLINE_CODE = /`([^`]+)`$/u;

const $applyInlineCodeShortcut = (text: TextNodeOfLexical, formats: VeRichTextFormats): void => {
  if ((formats.textFormats & CODE_TEXT_FORMAT) === 0 || text.hasFormat(CODE_FORMAT)) return;
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return;
  if (selection.anchor.key !== text.getKey()) return;
  const end = selection.anchor.offset;
  const typed = TYPED_INLINE_CODE.exec(text.getTextContent().slice(0, end));
  if (!typed) return;
  const [, code] = typed;
  const start = typed.index;
  const parts = text.splitText(
    ...[start, end].filter((at) => at > 0 && at < text.getTextContentSize())
  );
  const marked = parts[start === 0 ? 0 : 1];
  if (!marked) return;
  marked.setTextContent(code as string);
  marked.toggleFormat(CODE_FORMAT);
  marked.selectEnd();
  const caret = $getSelection();
  if ($isRangeSelection(caret)) caret.format &= ~CODE_TEXT_FORMAT;
};

const registerAllowedFormats = (
  editor: LexicalEditor,
  formats: VeRichTextFormats,
  styles: ReadonlySet<string>
): (() => void) => {
  const $keepAllowedTextFormats = (block: ElementNode) => {
    const allowed = block.getTextFormat() & formats.textFormats;
    if (allowed !== block.getTextFormat()) block.setTextFormat(allowed);
    if (!styles.has(block.getTextStyle()) && block.getTextStyle() !== "") block.setTextStyle("");
  };
  const $unwrapUnlessAllowed = (link: PageLinkNode) => {
    if (!formats.hasLinks) $unwrapLink(link);
  };

  return mergeRegister(
    editor.registerNodeTransform(TextNode, (text) => $applyBlockShortcut(text, formats)),
    editor.registerNodeTransform(TextNode, (text) => $applyInlineCodeShortcut(text, formats)),
    editor.registerNodeTransform(TextNode, (text) => {
      const allowed = text.getFormat() & formats.textFormats;
      if (allowed !== text.getFormat()) text.setFormat(allowed);
      if (!styles.has(text.getStyle()) && text.getStyle() !== "") text.setStyle("");
    }),
    editor.registerNodeTransform(ParagraphNode, $keepAllowedTextFormats),
    editor.registerNodeTransform(ListItemNode, $keepAllowedTextFormats),
    editor.registerNodeTransform(HeadingNode, (heading) => {
      if (formats.headings.includes(heading.getTag())) $keepAllowedTextFormats(heading);
      else $asParagraph(heading);
    }),
    editor.registerNodeTransform(QuoteNode, (quote) => {
      if (formats.hasQuotes) $keepAllowedTextFormats(quote);
      else $asParagraph(quote);
    }),
    editor.registerNodeTransform(ListNode, (list) => {
      if (!formats.lists.includes(list.getListType())) $asParagraphs(list);
    }),
    editor.registerNodeTransform(PageLinkNode, $unwrapUnlessAllowed),
    editor.registerNodeTransform(PageAutoLinkNode, $unwrapUnlessAllowed),
    editor.registerCommand(
      FORMAT_TEXT_COMMAND,
      (format) => ((TEXT_TYPE_TO_FORMAT[format] ?? 0) & formats.textFormats) === 0,
      COMMAND_PRIORITY_CRITICAL
    )
  );
};

const registerKeptOpaqueNodes = (editor: LexicalEditor, kept: readonly EditorNode[]) => {
  const stored = new WeakSet(kept);
  return mergeRegister(
    editor.registerNodeTransform(OpaqueNode, (node) => {
      if (!stored.has(node.__kept)) node.remove();
    }),
    editor.registerCommand(
      KEY_BACKSPACE_COMMAND,
      (event) => $deleteAroundOpaqueNodes(true, event),
      COMMAND_PRIORITY_CRITICAL
    ),
    editor.registerCommand(
      KEY_DELETE_COMMAND,
      (event) => $deleteAroundOpaqueNodes(false, event),
      COMMAND_PRIORITY_CRITICAL
    ),
    editor.registerCommand(
      DELETE_CHARACTER_COMMAND,
      (isBackward) => $deleteAroundOpaqueNodes(isBackward, null),
      COMMAND_PRIORITY_CRITICAL
    ),
    editor.registerCommand(
      DELETE_WORD_COMMAND,
      (isBackward) => $deleteAroundOpaqueNodes(isBackward, null),
      COMMAND_PRIORITY_CRITICAL
    ),
    editor.registerCommand(
      DELETE_LINE_COMMAND,
      (isBackward) => $deleteAroundOpaqueNodes(isBackward, null),
      COMMAND_PRIORITY_CRITICAL
    ),
    editor.registerCommand(
      REMOVE_TEXT_COMMAND,
      $removeTextAroundOpaqueNodes,
      COMMAND_PRIORITY_CRITICAL
    ),
    editor.registerCommand(CUT_COMMAND, $cutAroundOpaqueNodes, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(
      CONTROLLED_TEXT_INSERTION_COMMAND,
      $insertAroundOpaqueNodes,
      COMMAND_PRIORITY_CRITICAL
    ),
    editor.registerCommand(
      INSERT_PARAGRAPH_COMMAND,
      $insertAroundOpaqueNodes,
      COMMAND_PRIORITY_CRITICAL
    ),
    editor.registerCommand(
      INSERT_LINE_BREAK_COMMAND,
      $insertAroundOpaqueNodes,
      COMMAND_PRIORITY_CRITICAL
    ),
    editor.registerCommand(PASTE_COMMAND, $insertAroundOpaqueNodes, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(CLICK_COMMAND, $selectClickedOpaqueNode, COMMAND_PRIORITY_CRITICAL)
  );
};

const $blockWithTheCaretOnItsAddedLine = (): string | null => {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return null;
  const { anchor } = selection;
  const block = anchor.getNode();
  if (anchor.type !== "element" || !$isElementNode(block)) return null;
  const isOnAnAddedLine =
    anchor.offset === block.getChildrenSize() &&
    (block.isEmpty() || $isLineBreakNode(block.getLastChild()));
  return isOnAnAddedLine ? block.getKey() : null;
};

export function createPageEditor(
  twin: HTMLElement,
  state: VeEditorState,
  formats: VeRichTextFormats,
  events: PageEditorEvents,
  look: RenderedLook = { fixedNodes: null, theme: {} }
): PageEditor | null {
  let isLoaded = false;
  let hasFailedToLoad = false;
  let lastRange: RangeSelection | null = null;
  const editor = createEditor({
    namespace: NAMESPACE,
    nodes: [
      HeadingNode,
      QuoteNode,
      ListNode,
      ListItemNode,
      PageLinkNode,
      PageAutoLinkNode,
      OpaqueNode,
    ],
    onError: () => {
      if (isLoaded) events.onError();
      else hasFailedToLoad = true;
    },
    theme: look.theme,
  });
  loadState(editor, state);
  let shownTexts: ShownText[] = [];
  if (look.lines?.collapsesSpaces) {
    editor.update(
      () => {
        shownTexts = $collapseSpaces();
      },
      { discrete: true, tag: HISTORY_MERGE_TAG }
    );
  }
  const { fixedNodes } = look;
  if (fixedNodes) editor.getEditorState().read(() => $showFixedNodesAs(fixedNodes));
  const showDirectionOfTheSite = keepDirectionOfTheSite(twin);
  if (!hasFailedToLoad) {
    editor.setRootElement(twin);
    showDirectionOfTheSite();
    showLinesAsRendered(twin, look.lines);
  }
  if (hasFailedToLoad) {
    editor.setRootElement(null);
    return null;
  }
  isLoaded = true;
  const { emptyNodes } = look;
  if (emptyNodes) editor.getEditorState().read(() => $markTheEmptyAsRendered(editor, emptyNodes));
  const kept = editor.getEditorState().read($keptNodes);

  const $rangeToChange = (): RangeSelection | null => {
    const selection = $getSelection();
    if ($isRangeSelection(selection)) return selection;
    if (!lastRange) return null;
    const restored = lastRange.clone();
    $setSelection(restored);
    return restored;
  };

  const $rememberRange = (): void => {
    const selection = $getSelection();
    if ($isRangeSelection(selection)) lastRange = selection.clone();
  };

  const stateNow = (): VeEditorState =>
    stateOfEditor(editor.getEditorState().toJSON() as unknown as VeEditorState);

  let reported = JSON.stringify(stateNow());
  let selectedPlaceholders: HTMLElement[] = [];
  let blockWithTheCaretOnItsAddedLine: HTMLElement | null = null;

  const showTheAddedLineOf = (key: string | null) => {
    blockWithTheCaretOnItsAddedLine?.removeAttribute(DATA_VE_CARET_ON_ADDED_LINE_ATTR);
    blockWithTheCaretOnItsAddedLine = key === null ? null : editor.getElementByKey(key);
    blockWithTheCaretOnItsAddedLine?.setAttribute(DATA_VE_CARET_ON_ADDED_LINE_ATTR, "");
  };

  const reportChange = () => {
    const changed = stateNow();
    const serialized = JSON.stringify(changed);
    if (serialized === reported) return;
    reported = serialized;
    shownTexts = [];
    events.onChange(changed);
  };

  const showSelectedPlaceholders = (keys: readonly string[]) => {
    for (const placeholder of selectedPlaceholders) {
      placeholder.removeAttribute(DATA_VE_OPAQUE_SELECTED_ATTR);
    }
    selectedPlaceholders = keys.flatMap((key) => editor.getElementByKey(key) ?? []);
    for (const placeholder of selectedPlaceholders) {
      placeholder.setAttribute(DATA_VE_OPAQUE_SELECTED_ATTR, "");
    }
  };

  const updateSelection = (update: (selection: RangeSelection) => void): void => {
    editor.update(
      () => {
        const selection = $rangeToChange();
        if (selection) update(selection);
      },
      { discrete: true }
    );
  };

  const holdsItsOpaqueNodes = (
    editorState: EditorState,
    prevEditorState: EditorState,
    tags: ReadonlySet<string>
  ): boolean => {
    const held = editorState.read($keptNodes);
    if (isSameSequence(held, prevEditorState.read($keptNodes))) return true;
    const isMeant = tags.has(OPAQUE_REMOVAL_TAG) || tags.has(HISTORIC_TAG);
    return isMeant && isPartOfSequence(held, kept);
  };

  const $shownRange = (): RangeSelection | null => {
    const selection = $getSelection();
    if ($isRangeSelection(selection)) return selection;
    if (!lastRange) return null;
    const { anchor, focus } = lastRange;
    return $getNodeByKey(anchor.key) && $getNodeByKey(focus.key) ? lastRange : null;
  };

  const readShownRange = <Read>(read: (selection: RangeSelection) => Read): Read | null =>
    editor.getEditorState().read(() => {
      const selection = $shownRange();
      return selection ? read(selection) : null;
    });

  const $restoreSelection = (): void => {
    if (!lastRange) return;
    const { anchor, focus } = lastRange;
    if ($getNodeByKey(anchor.key) && $getNodeByKey(focus.key)) $setSelection(lastRange.clone());
  };

  const stopListening = mergeRegister(
    registerKeptOpaqueNodes(editor, kept),
    registerAllowedFormats(editor, formats, stylesIn(state)),
    registerRichText(editor),
    registerList(editor),
    registerHistory(editor, createEmptyHistoryState(), HISTORY_MERGE_PAUSE_MS),
    editor.registerUpdateListener(
      ({ dirtyElements, dirtyLeaves, editorState, prevEditorState, tags }) => {
        showDirectionOfTheSite();
        if (!holdsItsOpaqueNodes(editorState, prevEditorState, tags)) {
          editor.setEditorState(prevEditorState);
          return;
        }
        if (dirtyElements.size > 0 || dirtyLeaves.size > 0) reportChange();
        editorState.read($rememberRange);
        showSelectedPlaceholders(editorState.read($selectedOpaqueKeys));
        showTheAddedLineOf(editorState.read($blockWithTheCaretOnItsAddedLine));
        events.onSelection(editorState.read(() => $shownSelectionOf(editor)));
      }
    ),
    editor.registerCommand(
      KEY_ESCAPE_COMMAND,
      (event) => {
        event.preventDefault();
        events.onCancel();
        return true;
      },
      COMMAND_PRIORITY_HIGH
    ),
    editor.registerCommand(
      KEY_DOWN_COMMAND,
      (event) => {
        if (isToolbarKey(event) && events.onToolbarKey()) {
          event.preventDefault();
          return true;
        }
        if (!isLinkKey(event)) return false;
        event.preventDefault();
        events.onLinkKey();
        return true;
      },
      COMMAND_PRIORITY_HIGH
    )
  );

  return {
    destroy() {
      stopListening();
      editor.setRootElement(null);
    },
    placeCaret(position) {
      const shown = position && { ...position, offset: shownOffsetOf(shownTexts, position.offset) };
      editor.update(() => $placeCaret(shown), { discrete: true });
    },
    blocksToChange: () =>
      readShownRange((selection) =>
        $blocksOf(selection).flatMap((block) => editor.getElementByKey(block.getKey()) ?? [])
      ) ?? [],
    linkElement: () =>
      readShownRange((selection) => {
        const link = $linkNodeOf(selection);
        return link && editor.getElementByKey(link.getKey());
      }),
    restoreSelection() {
      editor.update($restoreSelection, { discrete: true });
    },
    selectionRect: () =>
      readShownRange((selection) =>
        selection.isCollapsed()
          ? (editor.getRootElement()?.getBoundingClientRect() ?? null)
          : $rangeRectOf(editor, selection)
      ),
    setBlockType(type) {
      updateSelection((selection) => $setBlockType(selection, type));
    },
    setLink(link) {
      updateSelection((selection) => {
        if (link === null) $removeLinks(selection);
        else $setLink(selection, link.url, link.newTab);
      });
    },
    shownSelection: () => editor.getEditorState().read(() => $shownSelectionOf(editor)),
    state: stateNow,
    toggleFormat(format) {
      updateSelection(() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, format));
    },
  };
}
