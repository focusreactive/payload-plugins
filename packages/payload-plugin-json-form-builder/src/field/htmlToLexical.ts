import type { DefaultTypedEditorState } from "@payloadcms/richtext-lexical";
import { attribute, parseHtml, safeUrl, type HtmlNode as Node } from "./richHtml";

export const textNode = (text: string, format: number) => ({
  type: "text",
  text,
  detail: 0,
  format,
  mode: "normal",
  style: "",
  version: 1,
});

const href = (attrs = "") => safeUrl(attribute(attrs, "href") ?? "") ?? "";

const opensNewTab = (attrs?: string) => attribute(attrs, "target") === "_blank";

const FORMAT: Record<string, number> = {
  strong: 1,
  b: 1,
  em: 2,
  i: 2,
  s: 4,
  strike: 4,
  del: 4,
  u: 8,
  code: 16,
};

const styleFormat = (attrs?: string) => {
  const style = attribute(attrs, "style") || "";
  return (style.includes("underline") ? 8 : 0) | (style.includes("line-through") ? 4 : 0);
};

const hex = (bytes: number) =>
  Array.from({ length: bytes * 2 }, () => Math.floor(Math.random() * 16).toString(16)).join("");

export const inlineBlock = (blockType: string) => ({
  type: "inlineBlock",
  fields: { id: hex(12), blockType },
  version: 1,
});

type Lexical = { type: string; [key: string]: unknown };
type Text = ReturnType<typeof textNode>;
type Inline = Text | Lexical;

const inline = (nodes: Node[], format = 0): Inline[] =>
  nodes.flatMap((node): Inline[] => {
    if (node.text !== undefined) return node.text ? [textNode(node.text, format)] : [];
    const tag = node.tag ?? "";
    if (tag === "br") return [{ type: "linebreak", version: 1 }];
    if (tag === "a") {
      const children = inline(node.children || [], format);
      if (!children.length) return [];
      const url = href(node.attrs);
      return [
        {
          type: "link",
          version: 3,
          direction: "ltr",
          format: "",
          indent: 0,
          fields: { linkType: "custom", url, newTab: opensNewTab(node.attrs) },
          children,
        },
      ];
    }
    return inline(node.children || [], format | (FORMAT[tag] || 0) | styleFormat(node.attrs));
  });

const element = (type: string, children: Inline[], rest: Record<string, unknown> = {}) => ({
  type,
  direction: "ltr",
  format: "",
  indent: 0,
  version: 1,
  ...rest,
  children,
});
const paragraph = (children: Inline[]) => element("paragraph", children, { textFormat: 0 });

export type Holds = { headings?: boolean; quotes?: boolean; rules?: boolean };
export const SIMPLE: Holds = { headings: false, quotes: false, rules: false };

export const listItem = (children: Inline[], value: number) => ({
  type: "listitem",
  direction: "ltr",
  format: "",
  indent: 0,
  version: 1,
  value,
  checked: undefined,
  children,
});

const NESTED = (node: Node) => node.tag === "ul" || node.tag === "ol";
const fills = (node: Node) => Boolean(node.tag || (node.text || "").trim());

const listItems = (nodes: Node[]): Node[] =>
  nodes.flatMap((node) => {
    if (node.tag !== "li") return [];
    const children = node.children || [];
    const nested = children.filter(NESTED);
    if (!nested.length) return [node];

    const own = children.filter((child) => !NESTED(child));
    return [
      ...(own.some(fills) ? [{ ...node, children: own }] : []),
      ...listItems(nested.flatMap((list) => list.children || [])),
    ];
  });

const list = (node: Node) => {
  const items = listItems(node.children || []);
  if (!items.length) return null;
  return {
    type: "list",
    direction: "ltr",
    format: "",
    indent: 0,
    version: 1,
    listType: node.tag === "ol" ? "number" : "bullet",
    tag: node.tag === "ol" ? "ol" : "ul",
    start: 1,
    children: items.map((item, index) => listItem(inline(item.children || []), index + 1)),
  };
};

const BLOCK = new Set([
  "p",
  "ul",
  "ol",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "div",
  "blockquote",
  "hr",
]);
const HEADING = /^h[1-6]$/u;

const isText = (node?: Inline): node is Text => node?.type === "text";

const blank = (node: Inline) => node.type === "linebreak" || (isText(node) && !node.text.trim());

const trimmed = (children: Inline[]) => {
  const items = [...children];
  while (items.length && blank(items[0])) items.shift();
  while (items.length && blank(items[items.length - 1])) items.pop();
  const [first] = items;
  if (isText(first)) items[0] = { ...first, text: first.text.trimStart() };
  const last = items.length - 1;
  const final = items[last];
  if (isText(final)) items[last] = { ...final, text: final.text.trimEnd() };
  return items;
};

const blocks = (nodes: Node[], holds: Holds): Lexical[] => {
  const out: Lexical[] = [];
  let run: Node[] = [];
  const push = (children: Inline[], keepEmpty = false) => {
    const content = trimmed(children);
    if (content.length) out.push(paragraph(content));
    else if (keepEmpty) out.push(paragraph([]));
  };
  const flush = () => {
    push(inline(run));
    run = [];
  };

  for (const node of nodes) {
    const tag = node.tag;
    if (!tag || !BLOCK.has(tag)) {
      run.push(node);
      continue;
    }
    flush();
    const held = inline(node.children || []);
    if (tag === "ul" || tag === "ol") out.push(...[list(node)].filter((entry) => entry !== null));
    else if (tag === "div") out.push(...blocks(node.children || [], holds));
    else if (tag === "hr") {
      if (holds.rules !== false) out.push({ type: "horizontalrule", version: 1 });
    } else if (tag === "blockquote" && holds.quotes !== false)
      out.push(element("quote", trimmed(held)));
    else if (HEADING.test(tag) && holds.headings !== false)
      out.push(element("heading", trimmed(held), { tag }));
    else if (HEADING.test(tag)) push(inline(node.children || [], 1));
    else push(held, tag === "p" && held.some((child) => child.type === "linebreak"));
  }
  flush();
  return out;
};

export const root = (children: Lexical[]) => ({
  root: { type: "root", direction: "ltr", format: "", indent: 0, version: 1, children },
});

export const htmlToLexical = (
  html?: string | null,
  holds: Holds = {}
): DefaultTypedEditorState | null => {
  const children = blocks(parseHtml(html || ""), holds);
  return children.length ? (root(children) as DefaultTypedEditorState) : null;
};
