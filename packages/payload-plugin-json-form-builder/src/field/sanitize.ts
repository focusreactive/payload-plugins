import { escapeHtml } from "@focus-reactive/payload-plugin-guard";
import { safeHtml } from "./richHtml.js";
import type { SafeNode } from "./richHtml.js";
import { isObject, isTyped } from "./typedJson.js";

const EMPTY = new Set(["br", "hr"]);

// A named entity such as `&mdash;` cannot open markup, so it is kept as written.
const escapeText = (text: string) =>
  text
    .replace(/&(?![a-z][a-z0-9]{1,31};)/gi, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const serialize = (nodes: SafeNode[]): string =>
  nodes
    .map((node) => {
      if ("text" in node) return escapeText(node.text);
      const attrs = Object.entries(node.attrs)
        .map(([name, value]) => ` ${name}="${escapeHtml(value)}"`)
        .join("");
      if (EMPTY.has(node.tag)) return `<${node.tag}${attrs}>`;
      return `<${node.tag}${attrs}>${serialize(node.children)}</${node.tag}>`;
    })
    .join("");

export const sanitizeHtml = (html: string): string => serialize(safeHtml(html));

const nodes = (list: unknown): unknown => (Array.isArray(list) ? list.map(node) : list);

const node = (entry: unknown): unknown => {
  if (!isObject(entry)) return entry;
  const { fields, rows, type, value } = entry as Record<string, unknown>;
  return {
    ...entry,
    ...(Array.isArray(fields) ? { fields: nodes(fields) } : {}),
    ...(Array.isArray(rows) ? { rows: rows.map(nodes) } : {}),
    ...(type === "richText" && typeof value === "string" ? { value: sanitizeHtml(value) } : {}),
  };
};

export const sanitizeRichText = (value: unknown): unknown =>
  isTyped(value) ? nodes(value) : value;
