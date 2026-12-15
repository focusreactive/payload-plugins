import { GuardError, escapeHtml } from "@focus-reactive/payload-plugin-guard";
import { safeHtml, type SafeNode } from "./richHtml.js";
import { isObject, isTyped } from "./typedJson.js";

const EMPTY = new Set(["br", "hr"]);

// A named entity such as `&mdash;` cannot open markup, so it is kept as written.
const escapeText = (text: string) =>
  text
    .replace(/&(?![a-zA-Z][a-zA-Z0-9]{1,31};)/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;");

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

const richValue = (value: string, limit: number) => {
  if (value.length > limit) throw new GuardError(400, "A rich text value is too long");
  return sanitizeHtml(value);
};

const node = (entry: unknown, limit: number): unknown => {
  if (!isObject(entry)) return entry;
  const { fields, rows, type, value } = entry as Record<string, unknown>;
  const nodes = (list: unknown): unknown =>
    Array.isArray(list) ? list.map((item) => node(item, limit)) : list;
  return {
    ...entry,
    ...(Array.isArray(fields) ? { fields: nodes(fields) } : {}),
    ...(Array.isArray(rows) ? { rows: rows.map((row) => nodes(row)) } : {}),
    ...(type === "richText" && typeof value === "string" ? { value: richValue(value, limit) } : {}),
  };
};

export const sanitizeRichText = (value: unknown, limit = Number.POSITIVE_INFINITY): unknown =>
  isTyped(value) ? value.map((entry) => node(entry, limit)) : value;
