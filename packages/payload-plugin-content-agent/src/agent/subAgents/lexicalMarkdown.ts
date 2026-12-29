import type { TextMatchTransformer } from "@lexical/markdown";
import { isRecord, isRichTextState, type RichTextNode } from "../../borders.js";
import type { SchemaField } from "../../types.js";
import { isUsableLinkUrl, opensInNewTab } from "../content/linkUrl.js";
import {
  findMarkdownImages,
  findMarkdownLinks,
  labelWithoutImages,
  NO_ADDRESSES,
  splitMarkdownBlocks,
} from "../content/markdownSyntax.js";
import {
  codeElement,
  codeMarkdown,
  codeText,
  fitElements,
  isMarkdownTable,
  keepCells,
  tableFromMarkdown,
  tableMarkdown,
  withNewCode,
  type KeptAsText,
} from "../content/richElements.js";
import { extractText } from "./programmaticOps.js";
import { linkFromTyped, replaceTypedLinks } from "../content/typedLinks.js";

// Lexical is imported lazily: a static import breaks the host bundler.
let _lex: Lex | null = null;

// Each lexical version reads a Markdown link in its own way. The links and images of the text are
// marked before lexical reads it, so every version makes the same nodes.
const MARK_START = "\uE000";
const MARK_LABEL = "\uE001";
const MARK_END = "\uE002";
const MARKED = new RegExp(`${MARK_START}(\\d+)${MARK_LABEL}([^${MARK_END}]*)${MARK_END}`, "u");

type Marked = { url: string } | { literal: string };

let marked: Marked[] = [];

function markLinks(markdown: string): string {
  const links = findMarkdownLinks(markdown)
    .filter(({ text, url }) => text.trim() !== "" && isUsableLinkUrl(url))
    .map(({ start, end, labelStart, labelEnd, url }) => ({
      start,
      end,
      label: labelWithoutImages(markdown.slice(labelStart, labelEnd)).replace(/\s*\n\s*/gu, " "),
      entry: { url },
    }));
  const images = findMarkdownImages(markdown).map(({ start, end }) => ({
    start,
    end,
    label: "",
    entry: { literal: markdown.slice(start, end) },
  }));
  const spans = [...links, ...images].sort((a, b) => a.start - b.start);
  let out = "";
  let last = 0;

  marked = spans.map(({ entry }) => entry);
  spans.forEach(({ start, end, label }, i) => {
    out += `${markdown.slice(last, start)}${MARK_START}${i}${MARK_LABEL}${label}${MARK_END}`;
    last = end;
  });

  return out + markdown.slice(last);
}

async function loadLex() {
  const [headless, lexical, richText, list, overflow, markdown, payloadLink] = await Promise.all([
    import("@lexical/headless"),
    import("lexical"),
    import("@lexical/rich-text"),
    import("@lexical/list"),
    import("@lexical/overflow"),
    import("@lexical/markdown"),
    import("@payloadcms/richtext-lexical"),
  ]);

  // Payload's LinkNode stores `fields: { url, linkType, newTab }`, not a URL string.
  const PAYLOAD_LINK: TextMatchTransformer = {
    ...markdown.LINK,
    dependencies: [payloadLink.LinkNode],
    export: (node, exportChildren) => {
      if (!payloadLink.$isLinkNode(node)) return null;
      const fields = node.getFields();
      const url = fields?.url || "";
      const textContent = exportChildren(node);

      return `[${textContent}](${url})`;
    },
    importRegExp: MARKED,
    getEndIndex: undefined,
    replace: (textNode, match) => {
      const [, index, linkText] = match;
      const entry = marked.at(Number(index));

      if (!entry) return;

      if ("literal" in entry) {
        textNode.setTextContent(entry.literal);

        return;
      }

      const linkUrl = entry.url;
      const linkNode = payloadLink.$createLinkNode({
        fields: { url: linkUrl, linkType: "custom", newTab: opensInNewTab(linkUrl) },
      });
      const lexicalTextNode = lexical.$createTextNode(linkText);

      lexicalTextNode.setFormat(textNode.getFormat());
      linkNode.append(lexicalTextNode);
      textNode.replace(linkNode);

      return lexicalTextNode;
    },
  };

  // Code blocks are cut out of the Markdown before: the editor here has no node for them.
  const PAYLOAD_TRANSFORMERS = markdown.TRANSFORMERS.filter(
    (transformer) => transformer !== markdown.CODE
  ).map((transformer) => (transformer === markdown.LINK ? PAYLOAD_LINK : transformer));

  return {
    createHeadlessEditor: headless.createHeadlessEditor,
    $getRoot: lexical.$getRoot,
    $createTextNode: lexical.$createTextNode,
    $convertToMarkdownString: markdown.$convertToMarkdownString,
    $convertFromMarkdownString: markdown.$convertFromMarkdownString,
    PAYLOAD_TRANSFORMERS,
    INLINE_TRANSFORMERS: PAYLOAD_TRANSFORMERS.filter(
      ({ type }) => type === "text-format" || type === "text-match"
    ),
    HeadingNode: richText.HeadingNode,
    QuoteNode: richText.QuoteNode,
    ListNode: list.ListNode,
    ListItemNode: list.ListItemNode,
    LinkNode: payloadLink.LinkNode,
    AutoLinkNode: payloadLink.AutoLinkNode,
    OverflowNode: overflow.OverflowNode,
  };
}

type Lex = Awaited<ReturnType<typeof loadLex>>;

async function getLex(): Promise<Lex> {
  _lex ??= await loadLex();

  return _lex;
}

function createEditor(lex: Lex) {
  return lex.createHeadlessEditor({
    nodes: [
      lex.HeadingNode,
      lex.QuoteNode,
      lex.ListNode,
      lex.ListItemNode,
      lex.LinkNode,
      lex.AutoLinkNode,
      lex.OverflowNode,
    ].filter(Boolean),
    onError: () => undefined,
  });
}

// An editor can make a link of the address inside a typed link: shown as is, it would read as a
// link in a link.
function showTypedLinks(node: unknown): unknown {
  if (!isRecord(node) || !Array.isArray(node.children)) return node;
  const next = replaceTypedLinks(node, linkFromTyped, NO_ADDRESSES);

  return { ...next, children: (next.children as unknown[]).map(showTypedLinks) };
}

// Must not run inside another editor.read(): Lexical globals conflict.
function nodesToMarkdown(lex: Lex, nodes: unknown[]): string {
  const children = nodes.map(showTypedLinks) as RichTextNode[];
  const tempEditor = createEditor(lex);
  const tempState = tempEditor.parseEditorState({
    root: {
      type: "root",
      version: 1,
      direction: "ltr",
      format: "",
      indent: 0,
      children,
    },
  });

  tempEditor.setEditorState(tempState);

  let markdown = "";

  tempEditor.read(() => {
    markdown = lex.$convertToMarkdownString(lex.PAYLOAD_TRANSFORMERS);
  });

  return markdown.trim();
}

// Any other node type must not go through parseEditorState:
// an unregistered type gives an empty state, and setEditorState then throws.
const MD_RENDERABLE = new Set(["paragraph", "heading", "list", "quote"]);

// An internal link has no url, so the markdown round-trip drops its document reference.
function containsInternalLink(node: unknown): boolean {
  if (!isRecord(node)) return false;
  const fields = isRecord(node.fields) ? node.fields : undefined;

  if (
    (node.type === "link" || node.type === "autolink") &&
    fields?.linkType === "internal" &&
    !fields.url
  )
    return true;
  if (Array.isArray(node.children)) return node.children.some(containsInternalLink);

  return false;
}

function structuralPlaceholder(node: unknown): string {
  const type = (isRecord(node) ? node.type : undefined) ?? "unknown";
  const blockType = isRecord(node) && isRecord(node.fields) ? node.fields.blockType : undefined;

  return `<${type}${blockType ? `: ${blockType}` : ""}> (structural node - preserved as-is; target it with expectedType:"${type}")`;
}

function internalLinkPlaceholder(node: RichTextNode): string {
  return `<${node?.type ?? "node"}: contains an internal document link> (cannot be edited via surgical replace without losing the link - use expectedType:"${node?.type}" only to remove it, or applyRichText transform mode to change its surrounding text)`;
}

/** The surgical view shows this node as its markdown, not as a placeholder. */
export const viewedAsText = (node: unknown): boolean =>
  isRecord(node) &&
  typeof node.type === "string" &&
  MD_RENDERABLE.has(node.type) &&
  !containsInternalLink(node);

const cellMarkdown = (lex: Lex) => (cell: unknown) =>
  isRecord(cell) && Array.isArray(cell.children) ? nodesToMarkdown(lex, cell.children) : "";

const READ_ONLY_TABLE =
  'holds merged cells, lists, media or document links that Markdown cannot carry: change its words with mode "transform"';

/** What a table or a code element holds, under its placeholder line. */
function structuralContent(lex: Lex, node: unknown, field: SchemaField | undefined): string {
  if (isRecord(node) && node.type === "table")
    return isMarkdownTable(node)
      ? `\n${tableMarkdown(node, cellMarkdown(lex))}`
      : ` (${READ_ONLY_TABLE})\n${tableMarkdown(node, extractText)}`;
  const code = codeMarkdown(field, node);

  return code === null ? "" : `\n${code}`;
}

export async function keyedMarkdownView(content: unknown, field?: SchemaField): Promise<string> {
  const children = isRichTextState(content) ? content.root.children : [];

  if (children.length === 0) return "";

  const lex = await getLex();

  const lines: string[] = [];

  for (let i = 0; i < children.length; i++) {
    const node = children[i];

    if (!MD_RENDERABLE.has(node?.type)) {
      lines.push(`[${i}] ${structuralPlaceholder(node)}${structuralContent(lex, node, field)}`);
      continue;
    }

    if (containsInternalLink(node)) {
      lines.push(`[${i}] ${internalLinkPlaceholder(node)}`);
      continue;
    }

    try {
      lines.push(`[${i}] ${nodesToMarkdown(lex, [node])}`);
    } catch {
      lines.push(`[${i}] ${structuralPlaceholder(node)}`);
    }
  }

  return lines.join("\n");
}

type JsonNode = Record<string, unknown>;

/** Markdown as nodes of any editor: tables and code are fitted to the field afterwards. */
function markdownToNodes(lex: Lex, markdown: string): JsonNode[] {
  const editor = createEditor(lex);

  const convert = (text: string, transformers: Lex["PAYLOAD_TRANSFORMERS"]): JsonNode[] => {
    editor.update(
      () => {
        lex.$convertFromMarkdownString(markLinks(text), transformers);
      },
      { discrete: true }
    );

    return editor.getEditorState().toJSON().root.children as unknown as JsonNode[];
  };

  const inline = (cell: string) =>
    convert(cell.replace(/<br\s*\/?>/giu, "\n"), lex.INLINE_TRANSFORMERS);

  const nodes = splitMarkdownBlocks(markdown).flatMap((block): JsonNode[] => {
    if (block.kind === "table") return [tableFromMarkdown(block, inline)];
    if (block.kind === "code") return [codeElement(block.code, block.language)];

    return block.source.trim()
      ? convert(block.source.replace(/^\n+|\n+$/gu, ""), lex.PAYLOAD_TRANSFORMERS)
      : [];
  });

  if (nodes.length === 0 && markdown.trim().length > 0) {
    throw new Error(`Could not convert markdown to Lexical nodes: ${markdown.slice(0, 100)}`);
  }

  return nodes;
}

/** A replaced table or code block keeps what Markdown has no sign for. */
function keepElement(
  lex: Lex,
  field: SchemaField | undefined,
  before: unknown,
  nodes: JsonNode[]
): JsonNode[] {
  if (!isRecord(before)) return nodes;
  const at = nodes.findIndex(({ type }) => type === (before.type === "table" ? "table" : "code"));

  if (at < 0) return nodes;
  const next =
    before.type === "table"
      ? keepCells(before, nodes[at], cellMarkdown(lex))
      : withNewCode(field, before, {
          code: codeText(nodes[at]),
          language: typeof nodes[at].language === "string" ? nodes[at].language : "",
        });

  return next ? nodes.map((node, i) => (i === at ? next : node)) : nodes;
}

export interface SurgicalEdit {
  key: string;
  action: "replace" | "remove" | "insertAfter" | "insertBefore";
  markdown?: string;
  expectedText?: string;
  expectedType?: string;
}

export async function applySurgicalEdits(
  content: unknown,
  edits: SurgicalEdit[],
  field?: SchemaField
): Promise<{ content: { root: Record<string, unknown> }; kept: KeptAsText[] }> {
  const lex = await getLex();

  const root = isRecord(content) ? content.root : undefined;

  if (!isRecord(root)) throw new TypeError("The rich text value has no root.");
  const children: unknown[] = Array.isArray(root.children) ? [...root.children] : [];

  const parsedNodes: Record<number, JsonNode[]> = {};
  const kept: KeptAsText[] = [];

  for (let i = 0; i < edits.length; i++) {
    const edit = edits[i];

    if (edit.markdown && edit.action !== "remove") {
      const parsed = markdownToNodes(lex, edit.markdown);
      const fitted = fitElements(
        field,
        edit.action === "replace"
          ? keepElement(lex, field, children[parseInt(edit.key, 10)], parsed)
          : parsed
      );

      parsedNodes[i] = fitted.nodes;
      kept.push(...fitted.kept);
    }
  }

  const sortedEdits = edits
    .map((edit, i) => ({ edit, editIndex: i, nodeIndex: parseInt(edit.key, 10) }))
    .filter(
      (entry) =>
        !isNaN(entry.nodeIndex) && entry.nodeIndex >= 0 && entry.nodeIndex < children.length
    )
    .sort((a, b) => b.nodeIndex - a.nodeIndex);

  for (const { edit, editIndex, nodeIndex } of sortedEdits) {
    const newNodes = parsedNodes[editIndex] || [];

    switch (edit.action) {
      case "remove":
        children.splice(nodeIndex, 1);
        break;
      case "replace":
        children.splice(nodeIndex, 1, ...newNodes);
        break;
      case "insertAfter":
        children.splice(nodeIndex + 1, 0, ...newNodes);
        break;
      case "insertBefore":
        children.splice(nodeIndex, 0, ...newNodes);
        break;
    }
  }

  // The spliced JSON is returned as is: the headless editor registers few node types
  // and drops every other one on re-serialization.
  return { content: { root: { ...root, children } }, kept };
}
