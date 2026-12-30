import { isUsableLinkUrl } from "./linkUrl.js";

/** Where an address stands in its text. */
export interface AddressSpan {
  from: number;
  to: number;
}

export interface MarkdownLink {
  start: number;
  end: number;
  labelStart: number;
  labelEnd: number;
  /** The anchor as a reader sees it, without Markdown marks. */
  text: string;
  url: string;
  /** The id of the definition, `[id]: url`, that holds the address. */
  definition?: string;
  /** Not set when a definition holds the address. */
  address?: AddressSpan;
}

/** `[id]: url`: the address of every `[text][id]` in the same text. */
export interface LinkDefinition {
  id: string;
  url: string;
  start: number;
  end: number;
  address: AddressSpan;
}

/** Addresses by definition id. */
export type LinkAddresses = ReadonlyMap<string, string>;

const MASK = "\u0000";
/** Stands for a node that is no text, such as a real link: no address runs over it. */
export const OBJECT_MARK = "\uFFFC";
const MAX_LABEL = 1000;
const MAX_TARGET = 2000;
const ESCAPABLE = /\\([!-/:-@[-`{-~])/gu;

const unescapeMarks = (text: string): string => text.replace(ESCAPABLE, "$1");

const isEscaped = (text: string, index: number): boolean => {
  let slashes = 0;

  while (text[index - 1 - slashes] === "\\") slashes += 1;

  return slashes % 2 === 1;
};

/** The text with each code block and code span blanked out, every other index unchanged. */
export function maskCode(text: string): string {
  let masked = "";

  for (const block of splitMarkdownBlocks(text)) {
    const { source } = block;

    masked +=
      block.kind === "code"
        ? MASK.repeat(source.length)
        : source.replace(/(?<![`\\])(`+)(?!`)([\s\S]*?[^`])\1(?!`)/gu, (span: string) =>
            MASK.repeat(span.length)
          );
  }

  return masked;
}

function labelEnd(text: string, start: number): number {
  let depth = 0;

  for (let i = start; i < Math.min(text.length, start + MAX_LABEL); i += 1) {
    const char = text[i];

    if (char === "\\") i += 1;
    else if (char === "\n" && /^\n[ \t\r]*\n/u.test(text.slice(i, i + 80))) return -1;
    else if (char === "[") depth += 1;
    else if (char === "]") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }

  return -1;
}

function bareTarget(text: string): string {
  let depth = 0;
  let i = 0;

  for (; i < text.length && text[i] > " " && text[i] !== OBJECT_MARK; i += 1) {
    if (text[i] === "\\") i += 1;
    else if (text[i] === "(") depth += 1;
    else if (text[i] === ")") {
      if (depth === 0) break;
      depth -= 1;
    }
  }

  return text.slice(0, i);
}

const TITLE_AND_END = /^(?:\s+(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:\\.|[^)\\])*\)))?\s*\)/u;

function targetAt(
  text: string,
  start: number
): Pick<MarkdownLink, "url" | "end" | "address"> | null {
  const rest = text.slice(start, start + MAX_TARGET);
  const lead = /^\(\s*/u.exec(rest)?.[0].length ?? 0;

  if (!lead) return null;
  const angled = /^<([^<>\n]*)>/u.exec(rest.slice(lead));
  const target = angled ? angled[0] : bareTarget(rest.slice(lead));
  const url = unescapeMarks(angled ? angled[1] : target).trim();
  const close = TITLE_AND_END.exec(rest.slice(lead + target.length));

  if (!url || !close || close[0].includes(OBJECT_MARK)) return null;
  const from = start + lead + (angled ? 1 : 0);

  return {
    url,
    end: start + lead + target.length + close[0].length,
    address: { from, to: from + (angled ? angled[1] : target).length },
  };
}

const DEFINITION =
  /^([ \t]*\[(?!\^)((?:\\.|[^[\]\\]){1,1000})\]:[ \t]*(?:\r?\n[ \t]*)?)(?:<([^<>\n]*)>|([^\s\uFFFC]+))(?:[ \t]+(?:"[^"\n\uFFFC]*"|'[^'\n\uFFFC]*'|\([^)\n\uFFFC]*\)))?[ \t]*\r?$/gmu;

const definitionId = (label: string): string => label.trim().replace(/\s+/gu, " ").toLowerCase();

/** A sentence mark after an address ends the sentence, not the address. */
function withoutEndMarks(address: string): string {
  let end = address.length;

  while (end > 0 && ".,;:!?".includes(address[end - 1])) end -= 1;

  return address.slice(0, end);
}

function definitionsIn(masked: string): LinkDefinition[] {
  if (!masked.includes("]:")) return [];

  return [...masked.matchAll(DEFINITION)].flatMap((match) => {
    const [source, lead, label, angled, bare] = match;
    const url = unescapeMarks(angled ?? withoutEndMarks(bare)).trim();
    const start = match.index;
    const from = start + lead.length + (angled === undefined ? 0 : 1);
    const address = { from, to: from + (angled ?? bare).length };

    return isUsableLinkUrl(url)
      ? [{ id: definitionId(label), url, start, end: start + source.length, address }]
      : [];
  });
}

export const linkDefinitions = (text: string): LinkDefinition[] => definitionsIn(maskCode(text));

/** The first definition of an id counts. */
export const addressesOf = (definitions: LinkDefinition[]): LinkAddresses =>
  new Map(definitions.map(({ id, url }): [string, string] => [id, url]).reverse());

function maskDefinitions(masked: string, definitions: LinkDefinition[]): string {
  let out = "";
  let last = 0;

  for (const { start, end } of definitions) {
    out += masked.slice(last, start) + MASK.repeat(end - start);
    last = end;
  }

  return out + masked.slice(last);
}

/** Of the definitions with these addresses, those that no part of the texts still points to. A
 * second definition of an id gives no address: it is text. */
export function unusedDefinitions(
  texts: string[],
  gone: LinkAddresses
): (definition: LinkDefinition) => boolean {
  const named = new Set(
    texts.flatMap((text) => {
      const masked = maskCode(text);
      const rest = maskDefinitions(masked, definitionsIn(masked));

      return [...rest.matchAll(/\[((?:\\.|[^[\]\\]){1,1000})\]/gu)].map(([, id]) =>
        definitionId(id)
      );
    })
  );

  return (definition) => gone.get(definition.id) === definition.url && !named.has(definition.id);
}

/** The first target of a Markdown link in the text that is not a usable URL. */
export function unusableMarkdownLink(markdown: string): string | null {
  for (const match of maskCode(markdown).matchAll(/\]\(\s*<?([^\s>)]+)/gu))
    if (!isUsableLinkUrl(match[1])) return match[1];

  return null;
}

/** `[text][id]`, `[text][]` or `[text]`, when a definition gives the address. */
function referenceAt(
  text: string,
  { start, close }: { start: number; close: number },
  addresses: LinkAddresses
) {
  if (!addresses.size) return null;
  const idEnd = text[close + 1] === "[" ? labelEnd(text, close + 1) : -1;
  const id = idEnd < 0 ? "" : text.slice(close + 2, idEnd);
  const definition = definitionId(id.trim() ? id : text.slice(start + 1, close));
  const url = addresses.get(definition);

  return url === undefined ? null : { url, end: idEnd < 0 ? close + 1 : idEnd + 1, definition };
}

export function plainLabel(label: string): string {
  return unescapeMarks(
    labelWithoutImages(label)
      .replace(/(?<!\\)(\*{1,3}|~~|`+)(?=\S)([\s\S]*?\S)\1/gu, "$2")
      .replace(/(?<![\p{L}\p{N}\\_])(_{1,3})(?=\S)([\s\S]*?\S)\1(?![\p{L}\p{N}_])/gu, "$2")
  );
}

type Span = Omit<MarkdownLink, "text">;

export const NO_ADDRESSES: LinkAddresses = new Map();
const BLANK_LINE = /\n[ \t\r]*\n/uy;

function dropFrom(spans: Span[], at: number): void {
  while (spans.length && spans[spans.length - 1].start > at) spans.pop();
}

/**
 * The links and the images of a text in one pass over its brackets. Markdown has no link inside a
 * link: the inner one counts. What stands in the label of an image is a part of the image.
 */
function scanSpans(text: string, addresses = NO_ADDRESSES): { links: Span[]; images: Span[] } {
  const links: Span[] = [];
  const images: Span[] = [];
  let open: Array<{ at: number; isImage: boolean }> = [];
  // The brackets below this depth hold a link already.
  let closedDepth = 0;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (char === "\\") i += 1;
    else if (char === "[")
      open.push({ at: i, isImage: text[i - 1] === "!" && !isEscaped(text, i - 1) });
    else if (char === "\n") {
      BLANK_LINE.lastIndex = i;

      if (BLANK_LINE.test(text)) {
        open = [];
        closedDepth = 0;
      }
    } else if (char === "]") {
      const bracket = open.pop();
      const holdsLink = open.length < closedDepth;

      closedDepth = Math.min(closedDepth, open.length);
      if (!bracket || i - bracket.at > MAX_LABEL || (holdsLink && !bracket.isImage)) continue;
      const { at, isImage } = bracket;
      const target = targetAt(text, i + 1) ?? referenceAt(text, { start: at, close: i }, addresses);

      if (!target) continue;
      if (isImage) for (const inner of [links, images]) dropFrom(inner, at);
      else closedDepth = open.length;
      (isImage ? images : links).push({
        ...target,
        start: isImage ? at - 1 : at,
        labelStart: at + 1,
        labelEnd: i,
      });
      i = target.end - 1;
    }
  }

  return { links, images };
}

/** The Markdown links of a text, not its images and not what stands in code. `addresses` is for a
 * text that is a part of a field: they count in place of the definitions in the text. */
export function findMarkdownLinks(
  text: string,
  { shown = text, addresses }: { shown?: string; addresses?: LinkAddresses } = {}
): MarkdownLink[] {
  const canRefer = addresses ? addresses.size > 0 : text.includes("]:");

  if (!text.includes("](") && !canRefer) return [];
  const masked = maskCode(text);
  const definitions = definitionsIn(masked);
  const known = addresses ?? addressesOf(definitions);

  return scanSpans(maskDefinitions(masked, definitions), known).links.map((link) => ({
    ...link,
    text: plainLabel(shown.slice(link.labelStart, link.labelEnd)),
  }));
}

/** The Markdown images of a text that stand outside its links and its code. */
export function findMarkdownImages(text: string): Array<{ start: number; end: number }> {
  if (!text.includes("](")) return [];
  const masked = maskCode(text);
  const { links, images } = scanSpans(masked);

  return images.filter(({ start }) =>
    links.every((link) => start < link.start || start >= link.end)
  );
}

/** A link label with each image in it replaced by the words that stand for the image. */
export function labelWithoutImages(label: string): string {
  let text = label;

  for (const image of scanSpans(label).images.reverse())
    text =
      text.slice(0, image.start) +
      label.slice(image.labelStart, image.labelEnd) +
      text.slice(image.end);

  return text;
}

/** The text with each Markdown link replaced by what `replace` returns, or left as it is. */
export function replaceMarkdownLinks(
  text: string,
  replace: (link: MarkdownLink) => string | null,
  addresses?: LinkAddresses
): string {
  let out = "";
  let last = 0;

  for (const link of findMarkdownLinks(text, { addresses })) {
    out += text.slice(last, link.start) + (replace(link) ?? text.slice(link.start, link.end));
    last = link.end;
  }

  return out + text.slice(last);
}

/** The text without the definitions that `drops` names. */
export function dropDefinitions(
  text: string,
  drops: (definition: LinkDefinition) => boolean
): string {
  let out = text;

  for (const { start, end } of linkDefinitions(text).filter(drops).reverse())
    out = joinAround(out.slice(0, start), out.slice(end).replace(/^\r?\n/u, ""));

  return out;
}

function joinAround(before: string, after: string): string {
  if (!after.trim()) return before.trimEnd();

  return /(?:^|\n\r?\n)$/u.test(before) ? before + after.replace(/^[\r\n]+/u, "") : before + after;
}

const inlineTarget = (url: string): string =>
  /[\s()<>]/u.test(url) ? `<${url.replace(/[<>]/gu, encodeURIComponent)}>` : url;

/**
 * Markdown in one form for every writer: line ends as `\n`, and each reference link with its
 * address in it. `addresses` holds the definitions that stand elsewhere in the field.
 */
export function plainFormMarkdown(markdown: string, addresses?: LinkAddresses): string {
  const text = markdown.replace(/\r\n?/gu, "\n");
  const used = new Map<string, string>();
  const inlined = replaceMarkdownLinks(
    text,
    ({ definition, labelStart, labelEnd: close, url }) => {
      if (definition === undefined) return null;
      used.set(definition, url);

      return `[${text.slice(labelStart, close)}](${inlineTarget(url)})`;
    },
    new Map([...(addresses ?? []), ...addressesOf(linkDefinitions(text))])
  );

  return used.size ? dropDefinitions(inlined, unusedDefinitions([inlined], used)) : text;
}

export type CellAlign = "left" | "center" | "right" | "";

export type MarkdownBlock =
  | { kind: "text"; source: string }
  | { kind: "code"; source: string; language: string; code: string }
  | {
      kind: "table";
      source: string;
      hasHeader: boolean;
      rows: string[][];
      aligns: CellAlign[];
    };

const FENCE = /^([ \t]*)(`{3,}|~{3,})[ \t]*(.*)$/u;
const ONE_LINE_FENCE = /^[ \t]*```(?!`)(.*[^`])```[ \t]*$/u;
const DELIMITER_CELL = /^:?-+:?$/u;

function rowCells(line: string): string[] | null {
  const trimmed = line.trim();
  const cells: string[] = [];
  let cell = "";

  for (let i = 0; i < trimmed.length; i += 1) {
    const char = trimmed[i];
    const ticks = char === "`" ? (/^`+/u.exec(trimmed.slice(i))?.[0] ?? "") : "";
    const close = ticks ? trimmed.indexOf(ticks, i + ticks.length) : -1;

    if (char === "\\" && i + 1 < trimmed.length) {
      cell += trimmed[i + 1] === "|" ? "|" : char + trimmed[i + 1];
      i += 1;
    } else if (close > 0) {
      cell += trimmed.slice(i, close + ticks.length).replaceAll("\\|", "|");
      i = close + ticks.length - 1;
    } else if (char === "|") {
      cells.push(cell);
      cell = "";
    } else cell += char;
  }

  if (!cells.length) return null;
  cells.push(cell);
  if (!cells[0].trim() && trimmed.startsWith("|")) cells.shift();
  if (cells.length > 1 && !cells[cells.length - 1].trim() && trimmed.endsWith("|")) cells.pop();

  return cells.map((text) => text.trim());
}

const isDelimiter = (cells: string[] | null): cells is string[] =>
  cells !== null && cells.length > 0 && cells.every((cell) => DELIMITER_CELL.test(cell));

const isFramedRow = (line: string): boolean => {
  const trimmed = line.trim();

  return trimmed.startsWith("|") && trimmed.endsWith("|") && (rowCells(trimmed)?.length ?? 0) > 1;
};

const alignOf = (cell: string): CellAlign => {
  if (cell.startsWith(":")) return cell.endsWith(":") ? "center" : "left";

  return cell.endsWith(":") ? "right" : "";
};

type Unsourced = MarkdownBlock extends infer Block
  ? Block extends unknown
    ? Omit<Block, "source">
    : never
  : never;
type Found = { block: Unsourced; next: number };

function codeAt(lines: string[], start: number): Found | null {
  const whole = ONE_LINE_FENCE.exec(lines[start]);

  if (whole)
    return {
      block: { kind: "code", language: "", code: whole[1].trim() },
      next: start + 1,
    };
  const open = FENCE.exec(lines[start]);

  if (!open || (open[2].startsWith("`") && open[3].includes("`"))) return null;
  const [, indent, fence, info] = open;
  let end = start + 1;

  while (end < lines.length) {
    const line = lines[end].trim();

    if (line.length >= fence.length && line === fence[0].repeat(line.length)) break;
    end += 1;
  }

  const code = lines
    .slice(start + 1, end)
    .map((line) => (indent && line.startsWith(indent) ? line.slice(indent.length) : line))
    .join("\n");

  return {
    block: {
      kind: "code",
      language: /^[\p{L}\p{N}+#._-]+/u.exec(info)?.[0] ?? "",
      code,
    },
    next: Math.min(end + 1, lines.length),
  };
}

function tableAt(lines: string[], start: number): Found | null {
  const first = rowCells(lines[start]);

  if (!first) return null;
  const delimiter = start + 1 < lines.length ? rowCells(lines[start + 1]) : null;
  const hasHeader = isDelimiter(delimiter);

  if (!hasHeader && !isFramedRow(lines[start])) return null;
  const rows = [first];
  let next = start + (hasHeader ? 2 : 1);

  for (; next < lines.length; next += 1) {
    const cells = hasHeader || isFramedRow(lines[next]) ? rowCells(lines[next]) : null;

    if (!cells || FENCE.test(lines[next])) break;
    rows.push(cells);
  }

  const width = Math.max(...rows.map((cells) => cells.length));

  return {
    block: {
      kind: "table",
      hasHeader,
      rows: rows.map((cells) => [...cells, ...new Array<string>(width - cells.length).fill("")]),
      aligns: hasHeader ? delimiter.map(alignOf) : [],
    },
    next,
  };
}

/** Cuts Markdown into tables, code blocks and the text between them. The sources, joined, are
 * the input. */
export function splitMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const sources = markdown.split("\n");
  const lines = sources.map((line) => line.replace(/\r$/u, ""));
  const blocks: MarkdownBlock[] = [];
  let textStart = 0;

  const push = (block: Unsourced, from: number, next: number) => {
    const source = sources.slice(from, next).join("\n") + (next < lines.length ? "\n" : "");

    blocks.push({ ...block, source });
  };

  for (let i = 0; i < lines.length;) {
    const found = codeAt(lines, i) ?? tableAt(lines, i);

    if (found) {
      if (i > textStart) push({ kind: "text" }, textStart, i);
      push(found.block, i, found.next);
      i = found.next;
      textStart = i;
    } else i += 1;
  }

  if (lines.length > textStart) push({ kind: "text" }, textStart, lines.length);

  return blocks;
}

/** A code block, or a table of more than one line. */
export const holdsBlockElement = (markdown: string): boolean =>
  splitMarkdownBlocks(markdown).some(
    ({ kind, source }) => kind === "code" || (kind === "table" && source.trim().includes("\n"))
  );

export function fencedCode(code: string, language = ""): string {
  const longest = Math.max(2, ...[...code.matchAll(/`+/gu)].map((run) => run[0].length));
  const fence = "`".repeat(longest + 1);

  return `${fence}${language}\n${code}\n${fence}`;
}

const DELIMITERS: Record<CellAlign, string> = {
  "": "---",
  left: ":---",
  center: ":---:",
  right: "---:",
};

export const escapeCell = (text: string): string =>
  text.replaceAll("|", "\\|").replace(/\s*\n\s*/gu, "<br>");

export const delimiterRow = (aligns: CellAlign[]): string =>
  `| ${aligns.map((align) => DELIMITERS[align]).join(" | ")} |`;
