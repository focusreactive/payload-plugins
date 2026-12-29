export interface MarkdownLink {
  start: number;
  end: number;
  labelStart: number;
  labelEnd: number;
  /** The anchor as a reader sees it, without Markdown marks. */
  text: string;
  url: string;
}

const MASK = "\u0000";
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
    else if (char === "\n" && /^\n[ \t]*\n/u.test(text.slice(i, i + 80))) return -1;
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

  for (; i < text.length && text[i] > " "; i += 1) {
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

function targetAt(text: string, start: number): { url: string; end: number } | null {
  const rest = text.slice(start, start + MAX_TARGET);
  const lead = /^\(\s*/u.exec(rest)?.[0].length ?? 0;

  if (!lead) return null;
  const angled = /^<([^<>\n]*)>/u.exec(rest.slice(lead));
  const target = angled ? angled[0] : bareTarget(rest.slice(lead));
  const url = unescapeMarks(angled ? angled[1] : target).trim();
  const close = TITLE_AND_END.exec(rest.slice(lead + target.length));

  return url && close ? { url, end: start + lead + target.length + close[0].length } : null;
}

function linkAt(text: string, start: number) {
  const close = labelEnd(text, start);
  const target = close < 0 ? null : targetAt(text, close + 1);

  return target ? { ...target, labelStart: start + 1, labelEnd: close } : null;
}

export function plainLabel(label: string): string {
  return unescapeMarks(
    labelWithoutImages(label)
      .replace(/(?<!\\)(\*{1,3}|~~|`+)(?=\S)([\s\S]*?\S)\1/gu, "$2")
      .replace(/(?<![\p{L}\p{N}\\_])(_{1,3})(?=\S)([\s\S]*?\S)\1(?![\p{L}\p{N}_])/gu, "$2")
  );
}

type Span = Omit<MarkdownLink, "text">;

function scanLinks(text: string, images: boolean): Span[] {
  const found: Span[] = [];

  for (let i = text.indexOf("["); i >= 0; i = text.indexOf("[", i)) {
    const link = isEscaped(text, i) ? null : linkAt(text, i);
    const image = text[i - 1] === "!" && !isEscaped(text, i - 1);
    // Markdown has no link inside a link: the inner one counts.
    const holdsLink =
      link !== null &&
      !image &&
      scanLinks(text.slice(link.labelStart, link.labelEnd), false).length > 0;

    if (link && image === images && !holdsLink) {
      const { end, labelStart, labelEnd: close, url } = link;

      found.push({ start: image ? i - 1 : i, end, labelStart, labelEnd: close, url });
    }

    i = link && !holdsLink && (image || !images) ? link.end : i + 1;
  }

  return found;
}

/** The Markdown links of a text, not its images and not what stands in code. */
export function findMarkdownLinks(text: string, shown = text): MarkdownLink[] {
  if (!text.includes("](")) return [];

  return scanLinks(maskCode(text), false).map((link) => ({
    ...link,
    text: plainLabel(shown.slice(link.labelStart, link.labelEnd)),
  }));
}

/** The Markdown images of a text that stand outside its links and its code. */
export function findMarkdownImages(text: string): Array<{ start: number; end: number }> {
  if (!text.includes("](")) return [];
  const masked = maskCode(text);
  const links = scanLinks(masked, false);

  return scanLinks(masked, true).filter(({ start }) =>
    links.every((link) => start < link.start || start >= link.end)
  );
}

/** A link label with each image in it replaced by the words that stand for the image. */
export function labelWithoutImages(label: string): string {
  let text = label;

  for (const image of scanLinks(label, true).reverse())
    text =
      text.slice(0, image.start) +
      label.slice(image.labelStart, image.labelEnd) +
      text.slice(image.end);

  return text;
}

/** The text with each Markdown link replaced by what `replace` returns, or left as it is. */
export function replaceMarkdownLinks(
  text: string,
  replace: (link: MarkdownLink) => string | null
): string {
  let out = "";
  let last = 0;

  for (const link of findMarkdownLinks(text)) {
    out += text.slice(last, link.start) + (replace(link) ?? text.slice(link.start, link.end));
    last = link.end;
  }

  return out + text.slice(last);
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

type Found = { block: MarkdownBlock; next: number };

function codeAt(lines: string[], start: number): Found | null {
  const whole = ONE_LINE_FENCE.exec(lines[start]);

  if (whole)
    return {
      block: { kind: "code", source: lines[start], language: "", code: whole[1].trim() },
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
      source: lines.slice(start, end + 1).join("\n"),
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
      source: lines.slice(start, next).join("\n"),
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
  const lines = markdown.split("\n");
  const blocks: MarkdownBlock[] = [];
  let text: string[] = [];

  const push = (block: MarkdownBlock, next: number) =>
    blocks.push({ ...block, source: block.source + (next < lines.length ? "\n" : "") });
  const flush = (next: number) => {
    if (text.length) push({ kind: "text", source: text.join("\n") }, next);
    text = [];
  };

  for (let i = 0; i < lines.length;) {
    const found = codeAt(lines, i) ?? tableAt(lines, i);

    if (found) {
      flush(i);
      push(found.block, found.next);
      i = found.next;
    } else {
      text.push(lines[i]);
      i += 1;
    }
  }

  flush(lines.length);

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
