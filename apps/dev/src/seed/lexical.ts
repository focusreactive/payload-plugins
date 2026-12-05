// --- Lexical node builders (Payload default editor) ------------------------------------------
// Child nodes are typed loosely by Payload (root.children is `{ [k]: unknown; type; version }[]`),
// so only the root needs the narrow `as const` on direction/format — the rest is free-form.
export type LexNode = { type: string; version: number; [k: string]: unknown };
export type Inline = string | LexNode;

// Inline text. `format` is a bitmask: bold=1, italic=2, underline=8, code=16.
export const BOLD = 1;
export const ITALIC = 2;
export const UNDERLINE = 8;
export const CODE = 16;
export const txt = (text: string, format = 0): LexNode => ({
  type: "text",
  detail: 0,
  format,
  mode: "normal",
  style: "",
  text,
  version: 1,
});
export const link = (text: string, url: string): LexNode => ({
  type: "link",
  fields: { linkType: "custom", newTab: true, url },
  children: [txt(text)],
  direction: "ltr",
  format: "",
  indent: 0,
  version: 3,
});
// Inline children may be plain strings (→ text nodes) or pre-built nodes (txt/link).
const asNode = (x: Inline): LexNode => (typeof x === "string" ? txt(x) : x);

// Block-level nodes.
export const para = (...children: Inline[]): LexNode => ({
  type: "paragraph",
  children: children.map(asNode),
  direction: "ltr",
  format: "",
  indent: 0,
  textFormat: 0,
  version: 1,
});
export const heading = (tag: "h2" | "h3", ...children: Inline[]): LexNode => ({
  type: "heading",
  tag,
  children: children.map(asNode),
  direction: "ltr",
  format: "",
  indent: 0,
  version: 1,
});
export const quote = (...children: Inline[]): LexNode => ({
  type: "quote",
  children: children.map(asNode),
  direction: "ltr",
  format: "",
  indent: 0,
  version: 1,
});
export const li = (...children: Inline[]): LexNode => ({
  type: "listitem",
  value: 1,
  children: children.map(asNode),
  direction: "ltr",
  format: "",
  indent: 0,
  version: 1,
});

// A list. Items may be plain strings, pre-built `li(...)` rows (for inline formatting), or a
// nested `list(...)` (wrapped in a listitem to indent it) — so lists can nest arbitrarily.
export const list = (listType: "bullet" | "number", ...items: (string | LexNode)[]): LexNode => ({
  type: "list",
  listType,
  tag: listType === "bullet" ? "ul" : "ol",
  start: 1,
  children: items.map((item, i) => {
    const node = typeof item === "string" ? li(item) : item.type === "listitem" ? item : li(item);
    return { ...node, value: i + 1 };
  }),
  direction: "ltr",
  format: "",
  indent: 0,
  version: 1,
});

// Root wrapper. Pass block-level nodes. The `as const` on the root is required — Payload types
// root.direction/format as unions, and a bare string literal widens to `string` otherwise.
export const doc = (...children: LexNode[]) => ({
  root: {
    type: "root",
    children,
    direction: "ltr" as const,
    format: "" as const,
    indent: 0,
    version: 1,
  },
});

export type RichText = ReturnType<typeof doc>;

let counter = 0;
/** A 24-hex id, unique within one seed run, for blocks that live inside rich text. */
const blockId = (): string => {
  counter += 1;
  return (Date.now().toString(16) + counter.toString(16).padStart(8, "0"))
    .padStart(24, "0")
    .slice(-24);
};

/** A block placed inside rich text (BlocksFeature). */
export const block = (blockType: string, fields: Record<string, unknown>): LexNode => ({
  type: "block",
  format: "",
  version: 2,
  fields: { id: blockId(), blockName: "", blockType, ...fields },
});

/** An inline block placed inside a paragraph. */
export const inlineBlock = (blockType: string, fields: Record<string, unknown>): LexNode => ({
  type: "inlineBlock",
  version: 1,
  fields: { id: blockId(), blockName: "", blockType, ...fields },
});

export const callout = (tone: "info" | "success" | "warning", title: string, body: RichText) =>
  block("callout", { tone, title, body });
export const testimonial = (quoteText: string, author: string, role: string) =>
  block("testimonial", { quote: quoteText, author, role });
export const cta = (label: string, url: string, style: "primary" | "secondary" = "primary") =>
  block("callToAction", { label, url, style });
export const term = (word: string, definition: string) =>
  inlineBlock("glossaryTerm", { term: word, definition });
