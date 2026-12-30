import { randomBytes } from "node:crypto";
import { isRecord } from "../../borders.js";
import type { SchemaField } from "../../types.js";
import { extractText } from "../subAgents/programmaticOps.js";
import { allText } from "./guards.js";
import {
  delimiterRow,
  escapeCell,
  fencedCode,
  type CellAlign,
  type MarkdownBlock,
} from "./markdownSyntax.js";

type Node = Record<string, unknown>;
type BlockDef = NonNullable<SchemaField["blocks"]>[number];

/** Content an editor has no element for: it was kept as text, and the person must hear it. */
export interface KeptAsText {
  /** The longest piece of it: the note holds while the document has this text. */
  probe: string;
  note: string;
}

export const HEADER_ROW = 1;
export const HEADER_COLUMN = 2;
const INLINE_CODE = 16;
const TABLE_TYPES = ["table", "tablerow", "tablecell"];

const childrenOf = (node: unknown): unknown[] =>
  isRecord(node) && Array.isArray(node.children) ? node.children : [];

const element = (type: string, children: Node[], more: Node = {}): Node => ({
  type,
  version: 1,
  direction: null,
  format: "",
  indent: 0,
  ...more,
  children,
});

export const textLeaf = (text: string, format = 0): Node => ({
  type: "text",
  version: 1,
  text,
  format,
  detail: 0,
  mode: "normal",
  style: "",
});

const longest = (texts: string[]): string =>
  texts.reduce((best, text) => (text.length > best.length ? text : best), "");

const textLeaves = (node: unknown): string[] =>
  isRecord(node) && typeof node.text === "string"
    ? [node.text]
    : childrenOf(node).flatMap(textLeaves);

const lineBreak = (): Node => ({ type: "linebreak", version: 1 });

const paragraph = (children: Node[], more: Node = {}): Node =>
  element("paragraph", children, { textFormat: 0, textStyle: "", ...more });

export const codeElement = (code: string, language: string): Node =>
  element(
    "code",
    code
      .split("\n")
      .flatMap((line, i) => [...(i > 0 ? [lineBreak()] : []), ...(line ? [textLeaf(line)] : [])]),
    { language: language || null }
  );

export const cellElement = (
  children: Node[],
  { headerState = 0, colSpan = 1, rowSpan = 1 } = {}
): Node =>
  element("tablecell", children.length ? children : [paragraph([])], {
    backgroundColor: null,
    colSpan,
    rowSpan,
    headerState,
  });

export const tableElement = (rows: Node[][]): Node =>
  element(
    "table",
    rows.map((cells) => element("tablerow", cells))
  );

/** A Markdown table as nodes. `inline` turns the Markdown of one cell into its paragraphs. */
export const tableFromMarkdown = (
  { rows, aligns, hasHeader }: Extract<MarkdownBlock, { kind: "table" }>,
  inline: (markdown: string) => Node[]
): Node =>
  tableElement(
    rows.map((cells, row) =>
      cells.map((cell, column) =>
        cellElement(
          inline(cell).map((node) => ({ ...node, format: aligns[column] ?? "" })),
          { headerState: hasHeader && row === 0 ? HEADER_ROW : 0 }
        )
      )
    )
  );

const LANGUAGE_NAMES = [
  ["js", "javascript", "node"],
  ["ts", "typescript"],
  ["jsx", "javascriptreact"],
  ["tsx", "typescriptreact"],
  ["sh", "bash", "shell", "zsh", "shellscript", "console"],
  ["html", "markup"],
  ["css"],
  ["json"],
  ["yml", "yaml"],
  ["md", "markdown"],
  ["py", "python"],
  ["rb", "ruby"],
  ["rs", "rust"],
  ["go", "golang"],
  ["cs", "csharp", "c#"],
  ["cpp", "c++"],
  ["kt", "kotlin"],
  ["gql", "graphql"],
  ["docker", "dockerfile"],
  ["php"],
  ["java"],
  ["swift"],
  ["sql"],
  ["xml"],
];
/** An embed offers these too, and the page runs or renders them. */
const EMBED_FORMATS = new Set(["js", "html", "css", "json", "yml", "md", "xml"]);
/** `cs` or `rs` can also be a locale or a country. */
const isShortCode = (name: string): boolean => /^(?!js$)[a-z]{2}$/u.test(name);
const PLAIN_NAMES = ["plaintext", "plain", "text", "txt", "none"];

const namesOf = (language: string): string[] =>
  LANGUAGE_NAMES.find((names) => names.includes(language)) ?? [language];

const optionsOf = (field: SchemaField) =>
  (field.options ?? []).map((option) =>
    typeof option === "string" ? { label: option, value: option } : option
  );

function optionFor(field: SchemaField, names: string[]): string | undefined {
  return optionsOf(field).find(({ label, value }) =>
    [value, label].some((name) => names.includes(String(name).toLowerCase()))
  )?.value;
}

/** A choice of programming languages, and not of embed formats, locales or countries. */
function isLanguageField(field: SchemaField): boolean {
  if (field.type !== "select" || field.hasMany) return false;
  const offers = (names: string[]) => optionFor(field, names) !== undefined;
  const found = LANGUAGE_NAMES.filter(offers);

  return (
    found.length > 1 &&
    found.some(([name]) => !EMBED_FORMATS.has(name)) &&
    found.some((names) => offers(names.filter((name) => !isShortCode(name))))
  );
}

function codeFieldOf(def: BlockDef | undefined): SchemaField | null {
  const fields = def?.fields.filter((field) => field.type === "code") ?? [];

  return fields.length === 1 ? fields[0] : null;
}

interface CodeBlockDef {
  slug: string;
  code: string;
  language: SchemaField;
}

/**
 * The block of the editor that shows code to a reader: one code field next to a choice of
 * languages. A code field alone can be an embed that the page runs, so it does not count.
 */
function codeBlockOf(field: SchemaField | undefined): CodeBlockDef | null {
  const found = (field?.blocks ?? []).flatMap((def) => {
    const code = codeFieldOf(def);
    const language = def.fields.find(isLanguageField);
    const needsMore = def.fields.some(
      (other) =>
        other.required &&
        other !== code &&
        other !== language &&
        (other.defaultValue === undefined || other.defaultValue === null)
    );

    return code && language && !needsMore && !code.readOnly
      ? [{ slug: def.slug, code: code.name, language, size: def.fields.length }]
      : [];
  });

  return found.sort((a, b) => a.size - b.size)[0] ?? null;
}

function languageValue(field: SchemaField, language: string): { value?: string; exact: boolean } {
  const wanted = language.toLowerCase();
  const exact = wanted ? optionFor(field, namesOf(wanted)) : undefined;

  if (exact !== undefined) return { value: exact, exact: true };
  const plain = optionFor(field, PLAIN_NAMES);

  if (plain !== undefined) return { value: plain, exact: !wanted };
  if (!field.required) return { exact: !wanted };
  const fallback =
    typeof field.defaultValue === "string" ? field.defaultValue : optionsOf(field)[0]?.value;

  return { value: fallback, exact: false };
}

const wrongLanguage = (field: SchemaField, language: string, set: string | undefined): string =>
  `The code block of "${field.name}" has no language ${language ? JSON.stringify(language) : "for plain text"}: ${set ? `it was set to "${set}"` : "it was left empty"}. The code itself is complete.`;

function codeBlockNode(
  field: SchemaField,
  def: CodeBlockDef,
  { code, language }: { code: string; language: string }
): { node: Node; kept: KeptAsText[] } {
  const { value, exact } = languageValue(def.language, language);

  return {
    node: {
      type: "block",
      version: 2,
      format: "",
      fields: {
        id: randomBytes(12).toString("hex"),
        blockName: "",
        blockType: def.slug,
        ...(value === undefined ? {} : { [def.language.name]: value }),
        [def.code]: code,
      },
    },
    kept: exact
      ? []
      : [{ probe: longest(code.split("\n")), note: wrongLanguage(field, language, value) }],
  };
}

export const codeText = (node: unknown): string =>
  childrenOf(node)
    .map((child) => (isRecord(child) && child.type === "linebreak" ? "\n" : extractText(child)))
    .join("");

const INLINE = new Set(["text", "link", "autolink", "linebreak", "tab", "inlineBlock"]);

function inlineOf(node: unknown): Node[] {
  return childrenOf(node)
    .filter(isRecord)
    .flatMap((child, i) => {
      if (INLINE.has(String(child.type))) return [child];
      const inner = inlineOf(child);

      return i > 0 && inner.length ? [textLeaf(" "), ...inner] : inner;
    });
}

const escapePipes = (node: Node): Node => {
  if (typeof node.text === "string") return { ...node, text: node.text.replaceAll("|", "\\|") };
  if (node.type === "linebreak") return textLeaf(" ");

  return Array.isArray(node.children)
    ? { ...node, children: node.children.filter(isRecord).map(escapePipes) }
    : node;
};

const isHeader = (cell: unknown): boolean =>
  isRecord(cell) && typeof cell.headerState === "number" && (cell.headerState & HEADER_ROW) > 0;

const isHeaderRow = (row: unknown): boolean =>
  childrenOf(row).length > 0 && childrenOf(row).every(isHeader);

const alignsOf = (row: unknown): CellAlign[] =>
  childrenOf(row).map((cell) => {
    const [first] = childrenOf(cell);
    const format = isRecord(first) ? first.format : "";

    return format === "left" || format === "center" || format === "right" ? format : "";
  });

function tableAsText(table: Node): Node {
  const lines = childrenOf(table).flatMap((row, i) => {
    const cells = childrenOf(row).flatMap((cell) => [
      ...inlineOf(cell).map(escapePipes),
      textLeaf(" | "),
    ]);
    const line = [textLeaf("| "), ...cells.slice(0, -1), textLeaf(" |")];

    return i === 0 && isHeaderRow(row) ? [line, [textLeaf(delimiterRow(alignsOf(row)))]] : [line];
  });

  return paragraph(mergeText(lines.flatMap((line, i) => (i > 0 ? [lineBreak(), ...line] : line))));
}

function mergeText(nodes: Node[]): Node[] {
  return nodes.reduce<Node[]>((merged, node) => {
    const last = merged.at(-1);

    if (last?.type === "text" && node.type === "text" && last.format === node.format)
      merged[merged.length - 1] = { ...last, text: `${String(last.text)}${String(node.text)}` };
    else merged.push(node);

    return merged;
  }, []);
}

function codeAsText(field: SchemaField | undefined, code: string): Node {
  const format = !field?.features || field.features.includes("inlineCode") ? INLINE_CODE : 0;

  return paragraph(
    code
      .split("\n")
      .flatMap((line, i) => [
        ...(i > 0 ? [lineBreak()] : []),
        ...(line ? [textLeaf(line, format)] : []),
      ])
  );
}

const missing = (field: SchemaField | undefined, what: string, how: string): string =>
  `${field ? `The editor of "${field.name}"` : "The editor"} has no ${what}, so the content was kept in full as text: ${how}. The page shows it as text.`;

/**
 * Puts tables and code in the form this field's editor has. Where it has no such element the
 * content stays as text, with a note for the person.
 */
export function fitElements(
  field: SchemaField | undefined,
  nodes: unknown[]
): { nodes: Node[]; kept: KeptAsText[] } {
  const kept: KeptAsText[] = [];
  const types = new Set(field?.nodeTypes);
  const hasTable = TABLE_TYPES.every((type) => types.has(type));
  const codeBlock = codeBlockOf(field);

  const fit = (node: Node): Node => {
    if (node.type === "code" && !types.has("code")) {
      const code = codeText(node);
      const language = typeof node.language === "string" ? node.language : "";

      if (field && codeBlock && code.trim()) {
        const built = codeBlockNode(field, codeBlock, { code, language });

        kept.push(...built.kept);

        return built.node;
      }

      if (!code.trim()) return codeAsText(field, code);
      kept.push({
        probe: longest(code.split("\n")),
        note: missing(
          field,
          "code block",
          `the ${language ? `${language} ` : ""}code stands in one paragraph, line by line`
        ),
      });

      return codeAsText(field, code);
    }

    if (node.type === "table" && !hasTable) {
      const text = tableAsText(node);

      kept.push({
        probe: longest(textLeaves(text)),
        note: missing(field, "table", "each row is a line with | between the cells"),
      });

      return text;
    }

    return Array.isArray(node.children)
      ? { ...node, children: node.children.filter(isRecord).map(fit) }
      : node;
  };

  return { nodes: nodes.filter(isRecord).map(fit), kept };
}

const CELL_INLINE = new Set(["text", "link", "autolink", "linebreak", "tab"]);

const isPlainInline = (node: unknown): boolean =>
  isRecord(node) &&
  CELL_INLINE.has(String(node.type)) &&
  !(isRecord(node.fields) && node.fields.doc != null) &&
  childrenOf(node).every(isPlainInline);

/** False for a table with merged cells, lists, media or document links: Markdown loses those. */
export const isMarkdownTable = (table: unknown): boolean =>
  childrenOf(table).every((row) =>
    childrenOf(row).every(
      (cell) =>
        isRecord(cell) &&
        (cell.colSpan ?? 1) === 1 &&
        (cell.rowSpan ?? 1) === 1 &&
        childrenOf(cell).every(
          (block) =>
            isRecord(block) && block.type === "paragraph" && childrenOf(block).every(isPlainInline)
        )
    )
  );

type CellMarkdown = (cell: unknown) => string;

export function tableMarkdown(table: unknown, cellMarkdown: CellMarkdown): string {
  return childrenOf(table)
    .flatMap((row, i) => {
      const line = `| ${childrenOf(row)
        .map((cell) => escapeCell(cellMarkdown(cell)))
        .join(" | ")} |`;

      return i === 0 && isHeaderRow(row) ? [line, delimiterRow(alignsOf(row))] : [line];
    })
    .join("\n");
}

/** The texts of the filled cells of a table. */
export const filledCells = (table: unknown): string[] =>
  childrenOf(table)
    .flatMap(childrenOf)
    .map((cell) => extractText(cell).trim())
    .filter(Boolean);

/** The old place of each new text: the same place first, then the first free one. */
function placesOf(before: string[], after: string[]): Array<number | undefined> {
  const free = new Set(before.keys());
  const places = after.map((text, i) => (before[i] === text && free.delete(i) ? i : undefined));

  return places.map((place, i) => {
    if (place !== undefined) return place;
    const at = [...free].find((candidate) => before[candidate] === after[i]);

    if (at !== undefined) free.delete(at);

    return at;
  });
}

const withHeaderState = (row: Node, header: boolean): Node => ({
  ...row,
  children: childrenOf(row)
    .filter(isRecord)
    .map((cell) => {
      const state = Number(cell.headerState ?? 0);

      return { ...cell, headerState: header ? state | HEADER_ROW : state & ~HEADER_ROW };
    }),
});

/**
 * The new table with every cell that reads as before taken from the old one, so that widths,
 * colours and formats Markdown has no sign for survive an edit of another cell.
 */
export function keepCells(before: Node, after: Node, cellMarkdown: CellMarkdown): Node {
  const oldRows = childrenOf(before).filter(isRecord);
  const newRows = childrenOf(after).filter(isRecord);
  // Compared as the view shows it: there, two paragraphs of a cell are one line with <br>.
  const read: CellMarkdown = (cell) => escapeCell(cellMarkdown(cell));
  const readRow = (row: Node) => JSON.stringify(childrenOf(row).map(read));
  const places = placesOf(oldRows.map(readRow), newRows.map(readRow));
  const free = [...oldRows.keys()].filter((i) => !places.includes(i));
  const oldWidth = childrenOf(oldRows[0]).length;
  const sameWidth = oldWidth > 0 && oldWidth === childrenOf(newRows[0]).length;
  const header = isHeaderRow(newRows[0]);
  const shown = isHeaderRow(oldRows[0]) ? alignsOf(oldRows[0]) : [];
  const wanted = header ? alignsOf(newRows[0]) : null;

  return {
    ...before,
    ...(sameWidth ? {} : { colWidths: undefined }),
    children: newRows.map((row, i) => {
      const source = places[i] ?? free.shift();

      if (source === undefined) return row;
      const kept = keepRowCells(oldRows[source], row, { read, shown, wanted });
      const wasHeader = source === 0 && i > 0;

      return header && (i === 0 || wasHeader) ? withHeaderState(kept, i === 0) : kept;
    }),
  };
}

const withFormat = (cell: Node, format: unknown): Node => ({
  ...cell,
  children: childrenOf(cell)
    .filter(isRecord)
    .map((block) => ({ ...block, format })),
});

interface RowReading {
  read: CellMarkdown;
  /** The alignment of each column in the view of the old table. */
  shown: CellAlign[];
  /** The alignment in the new Markdown, or null when it has no delimiter row. */
  wanted: CellAlign[] | null;
}

function keepRowCells(before: Node, after: Node, { read, shown, wanted }: RowReading): Node {
  const oldCells = childrenOf(before).filter(isRecord);
  const newCells = childrenOf(after).filter(isRecord);
  const places = placesOf(oldCells.map(read), newCells.map(read));
  const sameWidth = oldCells.length === newCells.length;

  return {
    ...before,
    children: newCells.map((cell, i) => {
      const place = places[i] ?? (sameWidth ? i : undefined);

      if (place === undefined) return cell;
      const old = oldCells[place];
      const align = wanted?.[i] ?? "";
      const [first] = childrenOf(old).filter(isRecord);
      const next = places[i] === undefined ? { ...old, children: cell.children } : old;

      if (wanted && align !== (shown[place] ?? "")) return withFormat(next, align);

      return next === old ? old : withFormat(next, first?.format ?? "");
    }),
  };
}

const defOf = (field: SchemaField | undefined, node: Node): BlockDef | undefined => {
  const slug = isRecord(node.fields) ? node.fields.blockType : undefined;

  return field?.blocks?.find((def) => def.slug === slug);
};

/** The code a node shows, as a fenced block: a code node, or a block with one code field. */
export function codeMarkdown(field: SchemaField | undefined, node: unknown): string | null {
  if (!isRecord(node)) return null;
  if (node.type === "code")
    return fencedCode(codeText(node), typeof node.language === "string" ? node.language : "");
  if (node.type !== "block" || !isRecord(node.fields)) return null;
  const def = defOf(field, node);
  const code = codeFieldOf(def);
  const value = code ? node.fields[code.name] : undefined;
  const language = def?.fields.find(isLanguageField);
  const languageName = language ? node.fields[language.name] : undefined;

  return typeof value === "string"
    ? fencedCode(value, typeof languageName === "string" ? languageName : "")
    : null;
}

/** An existing code element with new code in it. Its other fields stay as they are. */
export function withNewCode(
  field: SchemaField | undefined,
  node: Node,
  { code, language }: { code: string; language: string }
): Node | null {
  if (node.type === "code") return codeElement(code, language || String(node.language ?? ""));
  const def = defOf(field, node);
  const codeField = codeFieldOf(def);

  if (!codeField || codeField.readOnly || !isRecord(node.fields)) return null;
  const languageField = def?.fields.find(isLanguageField);
  const value =
    languageField && language
      ? optionFor(languageField, namesOf(language.toLowerCase()))
      : undefined;

  return {
    ...node,
    fields: {
      ...node.fields,
      [codeField.name]: code,
      ...(languageField && value !== undefined ? { [languageField.name]: value } : {}),
    },
  };
}

/** The notes on content that the document still holds as text. */
export function keptNotes(kept: KeptAsText[] | undefined, doc: unknown): string[] {
  if (!kept?.length) return [];
  const texts = allText(doc);

  return [
    ...new Set(
      kept.filter(({ probe }) => texts.some((text) => text.includes(probe))).map(({ note }) => note)
    ),
  ];
}
