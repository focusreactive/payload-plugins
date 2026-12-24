const MAX_CODE_POINT = 0x10ffff;

const character = (code: number) => (code <= MAX_CODE_POINT ? String.fromCodePoint(code) : "");

export const decode = (value: string) =>
  value
    .replace(/&#x([0-9a-f]+);/giu, (_, code: string) => character(Number.parseInt(code, 16)))
    .replace(/&#(\d+);/gu, (_, code: string) => character(Number(code)))
    .replace(/&rsquo;/gu, "\u2019")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&quot;/gu, '"')
    .replace(/&nbsp;/gu, " ")
    .replace(/&amp;/gu, "&");

export type HtmlNode = { tag?: string; attrs?: string; text?: string; children?: HtmlNode[] };

const VOID = new Set(["br", "img", "hr", "input", "meta", "link", "source", "wbr", "col", "area"]);

const MAX_DEPTH = 100;
const NAME = /[a-zA-Z0-9]+/uy;
const CLOSING = /\s*>/uy;

type Parent = HtmlNode & { children: HtmlNode[] };

export const parseHtml = (html: string): HtmlNode[] => {
  const root: Parent = { children: [] };
  const stack: Parent[] = [root];
  const open = new Map<string, number>();
  let gt = -2;

  const closeAt = (from: number) => {
    if (gt !== -1 && gt < from) gt = html.indexOf(">", from);
    return gt;
  };

  const close = (tag: string) => {
    if (!open.get(tag)) return;
    let node: HtmlNode;
    do {
      node = stack.pop() as HtmlNode;
      open.set(node.tag as string, (open.get(node.tag as string) as number) - 1);
    } while (node.tag !== tag);
  };

  let i = 0;
  while (i < html.length) {
    if (html[i] !== "<") {
      const end = html.indexOf("<", i);
      const stop = end === -1 ? html.length : end;
      stack[stack.length - 1].children.push({ text: decode(html.slice(i, stop)) });
      i = stop;
      continue;
    }

    const closing = html[i + 1] === "/";
    NAME.lastIndex = i + (closing ? 2 : 1);
    const name = NAME.exec(html)?.[0];
    if (!name) {
      i++;
      continue;
    }
    const nameEnd = NAME.lastIndex;
    const tag = name.toLowerCase();

    if (closing) {
      CLOSING.lastIndex = nameEnd;
      if (!CLOSING.test(html)) {
        i++;
        continue;
      }
      close(tag);
      i = CLOSING.lastIndex;
      continue;
    }

    const end = closeAt(nameEnd);
    if (end === -1) {
      i++;
      continue;
    }
    i = end + 1;
    if (stack.length > MAX_DEPTH) continue;

    const raw = html.slice(nameEnd, end);
    const node: Parent = { tag, attrs: raw.endsWith("/") ? raw.slice(0, -1) : raw, children: [] };
    stack[stack.length - 1].children.push(node);
    if (!VOID.has(tag)) {
      stack.push(node);
      open.set(tag, (open.get(tag) ?? 0) + 1);
    }
  }
  return root.children;
};

export const attribute = (attrs = "", name: string) => {
  const raw = attrs.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "u"))?.[1];
  return raw === undefined ? undefined : decode(raw);
};

export type SafeNode =
  | { text: string }
  | { tag: string; attrs: Record<string, string>; children: SafeNode[] };

const KEPT = new Set([
  "a",
  "b",
  "blockquote",
  "br",
  "code",
  "del",
  "div",
  "em",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "i",
  "li",
  "ol",
  "p",
  "s",
  "span",
  "strike",
  "strong",
  "sub",
  "sup",
  "u",
  "ul",
]);

const DROPPED = new Set([
  "embed",
  "frame",
  "frameset",
  "head",
  "iframe",
  "math",
  "noembed",
  "noframes",
  "noscript",
  "object",
  "option",
  "script",
  "select",
  "style",
  "svg",
  "template",
  "textarea",
  "title",
  "xmp",
]);

const SAFE_SCHEME = /^(https?|mailto|tel):/u;
const ANY_SCHEME = /^[^/?#]*:/u;
const SPACE = 0x20;
const DELETE = 0x7f;
const LAST_CONTROL = 0x9f;

const visible = (char: string) => {
  const code = char.codePointAt(0) ?? 0;
  return code > SPACE && (code < DELETE || code > LAST_CONTROL);
};

export const safeUrl = (url: string): string | undefined => {
  const bare = [...url].filter(visible).join("");
  return ANY_SCHEME.test(bare) && !SAFE_SCHEME.test(bare.toLowerCase()) ? undefined : url.trim();
};

const DECORATIONS = ["underline", "line-through"];

const attrsOf = (tag: string, raw: string | undefined): Record<string, string> => {
  if (tag === "a") {
    const href = safeUrl(attribute(raw, "href") ?? "");
    const newTab = attribute(raw, "target") === "_blank";
    return {
      ...(href ? { href } : {}),
      ...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {}),
    };
  }
  if (tag === "span") {
    const style = attribute(raw, "style") ?? "";
    const worn = DECORATIONS.filter((decoration) => style.includes(decoration));
    return worn.length ? { style: `text-decoration: ${worn.join(" ")}` } : {};
  }
  return {};
};

const clean = (nodes: HtmlNode[]): SafeNode[] =>
  nodes.flatMap((node): SafeNode[] => {
    if (node.text !== undefined) return [{ text: node.text }];
    const tag = node.tag ?? "";
    if (DROPPED.has(tag)) return [];
    const children = clean(node.children ?? []);
    if (!KEPT.has(tag)) return children;
    return [{ tag, attrs: attrsOf(tag, node.attrs), children }];
  });

export const safeHtml = (html: string): SafeNode[] => clean(parseHtml(html));
