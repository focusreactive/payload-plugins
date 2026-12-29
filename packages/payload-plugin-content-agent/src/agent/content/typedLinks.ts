import { isRecord } from "../../borders.js";
import { inlineNodesFromMarkdown, type LexicalNode } from "./lexicalEngine.js";
import { isUsableLinkUrl, opensInNewTab } from "./linkUrl.js";
import {
  type AddressSpan,
  addressesOf,
  findMarkdownLinks,
  linkDefinitions,
  OBJECT_MARK,
  unusedDefinitions,
  type LinkAddresses,
  type LinkDefinition,
  type MarkdownLink,
} from "./markdownSyntax.js";

const INLINE_CODE = 16;
const CODE_MARK = "\u0000";

interface Piece {
  node: unknown;
  start: number;
  end: number;
}

/** A Markdown link that stands in rich text as typed characters, not as a link node. */
interface TypedLink extends MarkdownLink {
  label: LexicalNode[];
  /** The links that the editor made of addresses in the title. */
  inTitle: LexicalNode[];
}

export type InlineSegment =
  | { kind: "node"; node: unknown }
  | { kind: "definition"; text: string }
  | { kind: "typed"; text: string; url: string };

const textOf = (node: unknown): string => {
  if (!isRecord(node)) return "";
  if (typeof node.text === "string") return node.text;

  return Array.isArray(node.children) ? node.children.map(textOf).join("") : "";
};

const isLink = (node: unknown): boolean =>
  isRecord(node) && (node.type === "link" || node.type === "autolink");

const bareAddress = (url: string): string =>
  url.replace(/^(?:https?:\/\/|mailto:)?(?:www\.)?/iu, "").replace(/\/$/u, "");

const urlOf = (node: LexicalNode): string => {
  const url = isRecord(node.fields) ? node.fields.url : node.url;

  return typeof url === "string" ? url : "";
};

// An editor can turn an address in typed Markdown into a link of its own while the person types.
function isOwnAddress(node: LexicalNode): boolean {
  const url = urlOf(node);
  const text = textOf(node);

  return url !== "" && text !== "" && bareAddress(url) === bareAddress(text);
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
      else if (isLink(node) && isOwnAddress(node)) {
        part = textOf(node);
        if (!/^$|[\s(<[]/u.test(shown.slice(-1))) mask = OBJECT_MARK.repeat(part.length);
      }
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
  !isLink(node) &&
  node.children.some((child) => isRecord(child) && child.type === "text");

/** The label nodes without links in them, and with the Markdown marks of a label that is one text
 * node made real. */
function labelNodes(label: LexicalNode[], text: string): LexicalNode[] {
  const nodes = label.flatMap((node) =>
    isLink(node) && Array.isArray(node.children) ? node.children.filter(isRecord) : [node]
  );
  const [only] = nodes;

  if (nodes.length !== 1 || only.type !== "text") return nodes;

  return inlineNodesFromMarkdown(textOf(only), only)?.nodes ?? [{ ...only, text }];
}

type InlineRun = ReturnType<typeof readInline>;

/** The link node that the editor made of an address, and the text of the address after it. */
function addressNode({ pieces, text }: InlineRun, { from, to }: AddressSpan) {
  const found = pieces.find(({ node, start }) => start === from && isLink(node));

  return found && isRecord(found.node)
    ? { url: urlOf(found.node), rest: text.slice(found.end, Math.max(found.end, to)) }
    : null;
}

/** The definitions of a run. A link node in one gives the exact address. Words that touch the node
 * make the line a text, except after a comma: an editor ends its link there, an address goes on. */
function definitionsOfRun(run: InlineRun): LinkDefinition[] {
  return linkDefinitions(run.text).flatMap((definition) => {
    const node = addressNode(run, definition.address);

    if (!node || /^[,;][\p{L}\p{N}]/u.test(node.rest)) return [definition];

    return /[\p{L}\p{N}]/u.test(node.rest) ? [] : [{ ...definition, url: node.url }];
  });
}

/** The children of every paragraph, heading and list item, at any depth. */
function inlineRuns(node: unknown): unknown[][] {
  if (!isRecord(node) || !Array.isArray(node.children) || node.type === "code") return [];

  return holdsLinks(node) ? [node.children] : node.children.flatMap(inlineRuns);
}

/** The addresses of all typed definitions of a rich text: new text can use each of them. */
export const definedAddresses = (root: unknown): LinkAddresses =>
  addressesOf(inlineRuns(root).flatMap((children) => definitionsOfRun(readInline(children))));

/** Markdown has no link inside a link: a link node in the brackets is the one that counts. */
function linksOfRun(run: InlineRun, addresses: LinkAddresses): MarkdownLink[] {
  const { pieces, shown, text } = run;

  return findMarkdownLinks(text, { shown, addresses })
    .map((link) => {
      const node = link.address ? addressNode(run, link.address) : null;

      return node && !node.rest ? { ...link, url: node.url } : link;
    })
    .filter(({ labelStart, labelEnd, url }) =>
      slice(pieces, labelStart, labelEnd).every(
        (node) =>
          !isLink(node) ||
          (isOwnAddress(node) &&
            (node.type === "autolink" || bareAddress(textOf(node)) === bareAddress(url)))
      )
    );
}

/** The addresses that the reference links of a rich text use. A definition that no link uses is
 * left out: it is text, and the address in it a link of its own. */
export function typedAddresses(root: unknown): LinkAddresses {
  const addresses = definedAddresses(root);

  if (!addresses.size) return addresses;
  const used = new Set(
    inlineRuns(root).flatMap((children) =>
      linksOfRun(readInline(children), addresses).map((link) => link.definition)
    )
  );

  return new Map([...addresses].filter(([id]) => used.has(id)));
}

function parts(children: unknown[], addresses: LinkAddresses): Array<unknown[] | TypedLink> {
  const run = readInline(children);
  const { pieces, shown } = run;
  const links = linksOfRun(run, addresses);

  if (!links.length) return [children];
  const out: Array<unknown[] | TypedLink> = [];
  let last = 0;

  for (const link of links) {
    out.push(slice(pieces, last, link.start), {
      ...link,
      label: labelNodes(slice(pieces, link.labelStart, link.labelEnd), link.text),
      inTitle: link.address ? slice(pieces, link.address.to, link.end).filter(isLink) : [],
    });
    last = link.end;
  }

  out.push(slice(pieces, last, shown.length));

  return out;
}

const nodeSegment = (node: unknown): InlineSegment => ({ kind: "node", node });

/** The children of a node as a reader sees them: a link typed as text counts as a link. */
export function inlineSegments(
  node: LexicalNode,
  addresses: LinkAddresses
): InlineSegment[] | null {
  if (!holdsLinks(node)) return null;

  return parts(node.children as unknown[], addresses).flatMap((part): InlineSegment[] =>
    Array.isArray(part)
      ? withoutDefinitions(part, addresses)
      : [{ kind: "typed", text: part.text, url: part.url }, ...part.inTitle.map(nodeSegment)]
  );
}

/** The address of a used definition counts once, as the link that uses it. */
function withoutDefinitions(children: unknown[], addresses: LinkAddresses): InlineSegment[] {
  const run = readInline(children);
  const { pieces, text } = run;
  const segments: InlineSegment[] = [];
  let last = 0;

  const pushNodes = (from: number, to: number) =>
    segments.push(...slice(pieces, from, to).map(nodeSegment));

  for (const { id, url, start, end, address } of definitionsOfRun(run)) {
    if (addresses.get(id) !== url) continue;
    pushNodes(last, start);
    segments.push(
      { kind: "definition", text: text.slice(start, end) },
      ...[...slice(pieces, start, address.from), ...slice(pieces, address.to, end)]
        .filter(isLink)
        .map(nodeSegment)
    );
    last = end;
  }

  if (!last) return children.map(nodeSegment);
  pushNodes(last, text.length);

  return segments;
}

/** The links of a title for the text after a link that lost its address. */
export const linksOfTitle = ({ inTitle }: TypedLink): LexicalNode[] =>
  inTitle.flatMap((node) => [{ type: "text", version: 1, text: " ", format: 0 }, node]);

/** Replaces the typed links of one node's own children. `null` leaves a link as it is typed. */
export function replaceTypedLinks(
  node: LexicalNode,
  replace: (link: TypedLink) => LexicalNode[] | null,
  addresses: LinkAddresses
): LexicalNode {
  if (!holdsLinks(node)) return node;
  const children = node.children as unknown[];
  const { pieces } = readInline(children);
  const found = parts(children, addresses);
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

/** The root without the typed definitions of `gone` that no text points to any more. */
export function dropTypedDefinitions(root: unknown, gone: LinkAddresses): unknown {
  const drops = unusedDefinitions(
    inlineRuns(root).map((children) => readInline(children).text),
    gone
  );

  const walk = (node: unknown): unknown[] => {
    const isFixed = isRecord(node) && (node.type === "code" || node.type === "tablecell");

    if (!isRecord(node) || !Array.isArray(node.children) || isFixed) return [node];

    if (!holdsLinks(node)) {
      const children = node.children.flatMap(walk);

      return children.length || !node.children.length ? [{ ...node, children }] : [];
    }

    const run = readInline(node.children);
    const { pieces, text } = run;
    const dropped = definitionsOfRun(run).filter(drops);

    if (!dropped.length) return [{ ...node, children: node.children.flatMap(walk) }];
    const children = keptAround(pieces, text, dropped);

    return children.length ? [{ ...node, children }] : [];
  };

  return walk(root)[0] ?? root;
}

function keptAround(pieces: Piece[], text: string, dropped: LinkDefinition[]): LexicalNode[] {
  const kept: LexicalNode[] = [];
  let last = 0;

  for (const { start, end } of dropped) {
    kept.push(...slice(pieces, last, start));
    last = text[end] === "\n" ? end + 1 : end;
  }

  kept.push(...slice(pieces, last, text.length));
  while (kept.at(-1)?.type === "linebreak") kept.pop();

  return kept;
}

/** Turns every link typed as text in the content into a link node, at any depth of the text. */
export function convertTypedLinks(content: unknown): { content: unknown; converted: number } {
  let converted = 0;

  if (!isRecord(content)) return { content, converted };
  const addresses = typedAddresses(content.root);
  const references = new Map<string, string>();

  const walk = (node: unknown): unknown => {
    if (!isRecord(node)) return node;

    if (!Array.isArray(node.children) || node.type === "code") return node;
    const next = replaceTypedLinks(
      node,
      (link) => {
        const nodes = linkFromTyped(link);

        if (nodes) converted += 1;
        if (nodes && link.definition !== undefined) references.set(link.definition, link.url);

        return nodes;
      },
      addresses
    );

    return { ...next, children: (next.children as unknown[]).map(walk) };
  };

  const root = dropTypedDefinitions(walk(content.root), references);

  return { content: { ...content, root }, converted };
}
