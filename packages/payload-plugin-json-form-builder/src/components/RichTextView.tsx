import { createElement, type ReactNode } from "react";
import { safeHtml, type SafeNode } from "../field/richHtml.js";

const STYLE = /^text-decoration: (.+)$/u;

const propsOf = (attrs: Record<string, string>, key: number) => {
  const { style, ...rest } = attrs;
  const decoration = style?.match(STYLE)?.[1];
  return { ...rest, key, ...(decoration ? { style: { textDecoration: decoration } } : {}) };
};

const draw = (nodes: SafeNode[]): ReactNode[] =>
  nodes.map((node, at) =>
    "text" in node
      ? node.text
      : createElement(node.tag, propsOf(node.attrs, at), ...draw(node.children))
  );

export const RichTextView = ({ html }: { html: string }) => <div>{draw(safeHtml(html))}</div>;
