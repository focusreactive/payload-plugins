import type { RawHtmlBlock } from "@/payload-types";

const CODE_CLOSERS = {
  script: /<\/script\s*>/giu,
  style: /<\/style\s*>/giu,
};
const TAG_START = /[a-zA-Z/!?]/u;
const NAME_CHAR = /\w/u;

type CodeElement = keyof typeof CODE_CLOSERS;

// Index of the `>` that ends the tag opened at `start`, or -1. A quote with no partner is plain text.
function tagEnd(html: string, start: number, lastQuote: Record<string, number>): number {
  for (let at = start + 1; at < html.length; at += 1) {
    const char = html.charAt(at);
    if (char === ">") return at;
    if ((char === '"' || char === "'") && at < lastQuote[char]) {
      at = html.indexOf(char, at + 1);
    }
  }
  return -1;
}

function codeElementAt(html: string, at: number): CodeElement | undefined {
  const name = html.slice(at + 1, at + 7).toLowerCase();
  const element = (Object.keys(CODE_CLOSERS) as CodeElement[]).find((candidate) =>
    name.startsWith(candidate)
  );
  if (!element) return undefined;
  return NAME_CHAR.test(html.charAt(at + 1 + element.length)) ? undefined : element;
}

// One left-to-right pass: every position is scanned at most once, so the time is linear in the input.
function removeMarkup(html: string): string {
  const parts: string[] = [];
  const unclosed = new Set<CodeElement>();
  const lastQuote = { '"': html.lastIndexOf('"'), "'": html.lastIndexOf("'") };
  let commentUnclosed = false;
  let tagsOpen = true;

  const markupEnd = (at: number): number => {
    if (!commentUnclosed && html.startsWith("<!--", at)) {
      const close = html.indexOf("-->", at + 4);
      if (close !== -1) return close + 3;
      commentUnclosed = true;
    }
    if (!tagsOpen || !TAG_START.test(html.charAt(at + 1))) return -1;
    const end = tagEnd(html, at, lastQuote);
    if (end === -1) {
      tagsOpen = false;
      return -1;
    }
    const element = codeElementAt(html, at);
    if (!element || unclosed.has(element)) return end + 1;
    const closer = CODE_CLOSERS[element];
    closer.lastIndex = end + 1;
    if (closer.test(html)) return closer.lastIndex;
    unclosed.add(element);
    return end + 1;
  };

  let copied = 0;
  let at = html.indexOf("<");
  while (at !== -1) {
    const end = markupEnd(at);
    if (end === -1) {
      at = html.indexOf("<", at + 1);
    } else {
      parts.push(html.slice(copied, at), " ");
      copied = end;
      at = html.indexOf("<", end);
    }
  }
  parts.push(html.slice(copied));
  return parts.join("");
}

const NAMED_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&gt;": ">",
  "&lt;": "<",
  "&nbsp;": " ",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
};

function decodeEntities(input: string): string {
  return input.replace(
    /&(?:amp|gt|lt|nbsp|quot|apos|#39);/gu,
    (match) => NAMED_ENTITIES[match] ?? match
  );
}

export function stripHtml(html: string): string {
  return decodeEntities(removeMarkup(html)).replace(/\s+/gu, " ").trim();
}

export function extractRawHtmlText(block: RawHtmlBlock): string {
  return stripHtml(block.html ?? "");
}
