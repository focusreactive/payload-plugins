import { isRecord } from "../../borders.js";
import { inlineNodesFromMarkdown, type LexicalNode } from "./lexicalEngine.js";
import { isUsableLinkUrl, opensInNewTab } from "./linkUrl.js";
import { findMarkdownLinks, type MarkdownLink } from "./markdownSyntax.js";

const INLINE_CODE = 16;
const CODE_MARK = "\u0000";
const OBJECT_MARK = "\uFFFC";

interface Piece {
  node: unknown;
  start: number;
  end: number;
}

/** A Markdown link that stands in rich text as typed characters, not as a link node. */
interface TypedLink extends MarkdownLink {
  label: LexicalNode[];
}

export type InlineSegment =
  | { kind: "node"; node: unknown }
  | { kind: "typed"; text: string; url: string };

const textOf = (node: unknown): string => {
  if (!isRecord(node)) return "";
  if (typeof node.text === "string") return node.text;

  return Array.isArray(node.children) ? node.children.map(textOf).join("") : "";
};

// An editor can turn the address of a typed link into a link of its own while the person types.
function isOwnAddress(node: LexicalNode): boolean {
  const url = isRecord(node.fields) ? node.fields.url : node.url;
  const text = textOf(node);

  return (
    typeof url === "string" &&
    text !== "" &&
    url.replace(/\/$/u, "").endsWith(text.replace(/\/$/u, ""))
  );
}

function readInline(children: unknown[]) {
  const pieces: Piece[] = [];
  let shown = "";
  let text = "";

  for (const node of children) {
    let part = OBJECT_MARK;
    let mask: string | undefined;

    if (isRecord(node)) {
      if (node.type === "text") {
        part = textOf(node);
        if (typeof node.format === "number" && node.format & INLINE_CODE)
          mask = CODE_MARK.repeat(part.length);
      } else if (node.type === "linebreak") part = "\n";
      else if ((node.type === "link" || node.type === "autolink") && isOwnAddress(node))
        part = textOf(node);
    }

    pieces.push({ node, start: shown.length, end: shown.length + part.length });
    shown += part;
    text += mask ?? part;
  }

  return { pieces, shown, text };
}

function slice(pieces: Piece[], from: number, to: number): LexicalNode[] {
  return pieces.flatMap(({ node, start, end }) => {
    if (!isRecord(node) || end <= from || start >= to) return [];

    return node.type === "text"
      ? [{ ...node, text: textOf(node).slice(Math.max(0, from - start), to - start) }]
      : [node];
  });
}

const holdsLinks = (node: LexicalNode): boolean =>
  Array.isArray(node.children) &&
  node.type !== "code" &&
  node.type !== "link" &&
  node.type !== "autolink" &&
  node.children.some((child) => isRecord(child) && child.type === "text");

/** The label nodes, with the Markdown marks of a label that is one text node made real. */
function labelNodes(nodes: LexicalNode[], text: string): LexicalNode[] {
  const [only] = nodes;

  if (nodes.length !== 1 || only.type !== "text") return nodes;

  return inlineNodesFromMarkdown(textOf(only), only)?.nodes ?? [{ ...only, text }];
}

function parts(children: unknown[]): Array<unknown[] | TypedLink> {
  const { pieces, shown, text } = readInline(children);
  const links = findMarkdownLinks(text, shown);

  if (!links.length) return [children];
  const out: Array<unknown[] | TypedLink> = [];
  let last = 0;

  for (const link of links) {
    out.push(slice(pieces, last, link.start), {
      ...link,
      label: labelNodes(slice(pieces, link.labelStart, link.labelEnd), link.text),
    });
    last = link.end;
  }

  out.push(slice(pieces, last, shown.length));

  return out;
}

/** The children of a node as a reader sees them: a link typed as text counts as a link. */
export const inlineSegments = (node: LexicalNode): InlineSegment[] | null =>
  holdsLinks(node)
    ? parts(node.children as unknown[]).flatMap((part): InlineSegment[] =>
        Array.isArray(part)
          ? part.map((child) => ({ kind: "node", node: child }))
          : [{ kind: "typed", text: part.text, url: part.url }]
      )
    : null;

/** Replaces the typed links of one node's own children. `null` leaves a link as it is typed. */
export function replaceTypedLinks(
  node: LexicalNode,
  replace: (link: TypedLink) => LexicalNode[] | null
): LexicalNode {
  if (!holdsLinks(node)) return node;
  const children = node.children as unknown[];
  const { pieces } = readInline(children);
  const found = parts(children);
  let changed = false;

  const next = found.flatMap((part) => {
    if (Array.isArray(part)) return part;
    const replaced = replace(part);

    changed ||= replaced !== null;

    return replaced ?? slice(pieces, part.start, part.end);
  });

  return changed ? { ...node, children: next } : node;
}

export function linkFromTyped({ label, text, url }: TypedLink): LexicalNode[] | null {
  if (!isUsableLinkUrl(url) || !text.trim()) return null;

  return [
    {
      type: "link",
      version: 3,
      direction: null,
      format: "",
      indent: 0,
      fields: { url, newTab: opensInNewTab(url), linkType: "custom" },
      children: label,
    },
  ];
}

/** Turns every link typed as text in the content into a link node, at any depth of the text. */
export function convertTypedLinks(content: unknown): { content: unknown; converted: number } {
  let converted = 0;

  const walk = (node: unknown): unknown => {
    if (!isRecord(node)) return node;

    if (!Array.isArray(node.children) || node.type === "code") return node;
    const next = replaceTypedLinks(node, (link) => {
      const nodes = linkFromTyped(link);

      if (nodes) converted += 1;

      return nodes;
    });

    return { ...next, children: (next.children as unknown[]).map(walk) };
  };

  if (!isRecord(content)) return { content, converted };
  const root = walk(content.root);

  return { content: { ...content, root }, converted };
}
