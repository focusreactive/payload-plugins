const MAX_CODE_POINT = 0x10ffff;

const character = (code: number) => (code <= MAX_CODE_POINT ? String.fromCodePoint(code) : "");

export const decode = (value: string) =>
  value
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => character(Number.parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code: string) => character(Number(code)))
    .replace(/&rsquo;/g, "\u2019")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");

export type HtmlNode = { tag?: string; attrs?: string; text?: string; children?: HtmlNode[] };

const VOID = new Set(["br", "img", "hr", "input", "meta", "link", "source", "wbr", "col", "area"]);

export const parseHtml = (html: string): HtmlNode[] => {
  const root: HtmlNode = { children: [] };
  const stack: HtmlNode[] = [root];
  const re = /<\/([a-zA-Z0-9]+)\s*>|<([a-zA-Z0-9]+)([^>]*?)\/?>|([^<]+)/g;
  let m: RegExpExecArray | null;

  while ((m = re.exec(html))) {
    const top = stack[stack.length - 1];
    if (m[1]) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === m[1].toLowerCase()) {
          stack.length = i;
          break;
        }
      }
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      const node: HtmlNode = { tag, attrs: m[3] || "", children: [] };
      top.children!.push(node);
      if (!VOID.has(tag)) stack.push(node);
    } else if (m[4]) {
      top.children!.push({ text: decode(m[4]) });
    }
  }
  return root.children!;
};

export const attribute = (attrs = "", name: string) => {
  const raw = attrs.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`))?.[1];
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

const SAFE_SCHEME = /^(https?|mailto|tel):/i;
const ANY_SCHEME = /^[^/?#]*:/;
const SPACE = 0x20;
const DELETE = 0x7f;
const LAST_CONTROL = 0x9f;

const visible = (char: string) => {
  const code = char.codePointAt(0) ?? 0;
  return code > SPACE && (code < DELETE || code > LAST_CONTROL);
};

export const safeUrl = (url: string): string | undefined => {
  const bare = [...url].filter(visible).join("");
  return ANY_SCHEME.test(bare) && !SAFE_SCHEME.test(bare) ? undefined : url.trim();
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
