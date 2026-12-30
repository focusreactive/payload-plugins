import { beforeAll, describe, expect, it, vi } from "vitest";
import { MockLanguageModelV3 } from "ai/test";
import { sanitizeConfig } from "payload";
import {
  BlocksFeature,
  CodeBlock,
  EXPERIMENTAL_TableFeature,
  lexicalEditor,
} from "@payloadcms/richtext-lexical";
import { introspectSchema } from "../src/schema/introspector.js";
import { createContentEditorTools } from "../src/agent/content/contentEditor.js";
import { describeChanges } from "../src/agent/content/changeFacts.js";
import {
  collectDocumentLinks,
  collectLinksInText,
  findLinkIssues,
  linksIn,
  unlinkByUrl,
} from "../src/agent/content/links.js";
import { validateLexical } from "../src/agent/content/lexicalEngine.js";
import { codeElement, fitElements, keptNotes } from "../src/agent/content/richElements.js";
import { createRichTextTools } from "../src/agent/content/richtextTools.js";
import { createDocumentRewriteTools } from "../src/agent/content/documentRewrite.js";
import { linkInventory } from "../src/agent/tools/listLinks.js";
import { createImportArticleTool } from "../src/agent/tools/importArticle.js";
import { safeFetch } from "../src/agent/tools/web.js";
import { withContentAgent } from "../src/mcpLayer/index.js";
import type { SchemaContext } from "../src/types.js";

vi.mock("../src/agent/tools/web.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/agent/tools/web.js")>()),
  safeFetch: vi.fn(),
}));

const text = (value: string, format = 0) => ({
  type: "text",
  version: 1,
  text: value,
  format,
  detail: 0,
  mode: "normal",
  style: "",
});
const element = (type: string, children: unknown[], extra: Record<string, unknown> = {}) => ({
  type,
  version: 1,
  direction: null,
  format: "",
  indent: 0,
  ...extra,
  children,
});
const p = (...children: unknown[]) => element("paragraph", children);
const body = (...children: unknown[]) => ({ root: element("root", children) });
const autolink = (url: string) =>
  element("autolink", [text(url)], { fields: { url, linkType: "custom", newTab: false } });
const cell = (value: string, extra: Record<string, unknown> = {}) =>
  element("tablecell", [p(text(value))], {
    headerState: 0,
    colSpan: 1,
    rowSpan: 1,
    backgroundColor: null,
    ...extra,
  });
const row = (...cells: unknown[]) => element("tablerow", cells);
const table = (...rows: unknown[]) => element("table", rows, { colWidths: [120, 240] });

const embed = { slug: "embed", fields: [{ name: "markup", type: "code", required: true }] };
const page = {
  slug: "page",
  fields: [
    { name: "format", type: "select", options: ["html", "markdown"], defaultValue: "html" },
    { name: "html", type: "code" },
  ],
};
const sample = {
  slug: "sample",
  fields: [
    { name: "syntax", type: "select", options: ["typescript", "bash", "plaintext"] },
    { name: "file", type: "text" },
    { name: "source", type: "code", required: true },
  ],
};

const note = { slug: "note", fields: [{ name: "words", type: "richText" }] };

type FieldName = "rich" | "premade" | "plain" | "embeds";

let config: any;
let schema: SchemaContext;

beforeAll(async () => {
  const withBlocks = (blocks: unknown[], tables: boolean) =>
    lexicalEditor({
      features: ({ defaultFeatures }) => [
        ...defaultFeatures,
        ...(tables ? [EXPERIMENTAL_TableFeature()] : []),
        BlocksFeature({ blocks: blocks as any }),
      ],
    });

  config = await sanitizeConfig({
    secret: "x",
    db: { defaultIDType: "number", init: () => ({}) },
    editor: lexicalEditor({}),
    collections: [
      {
        slug: "entries",
        versions: { drafts: true },
        fields: [
          { name: "name", type: "text" },
          { name: "rich", type: "richText", editor: withBlocks([embed, sample, note], true) },
          { name: "premade", type: "richText", editor: withBlocks([CodeBlock()], false) },
          { name: "plain", type: "richText" },
          { name: "embeds", type: "richText", editor: withBlocks([embed, page], false) },
          {
            name: "buttons",
            type: "array",
            fields: [
              { name: "label", type: "text" },
              { name: "href", type: "text" },
            ],
          },
        ],
      },
    ],
  } as any);
  schema = introspectSchema(config);
});

const fields = () => schema.collections.find(({ slug }) => slug === "entries")!.fields;
const opts = { toolCallId: "t", messages: [] } as any;

function open(field: FieldName, ...children: unknown[]) {
  const doc: any = { id: 1, [field]: body(...children) };
  const workspace: any = {
    ref: { current: doc },
    collection: "entries",
    original: structuredClone(doc),
  };
  const tools = createRichTextTools(workspace, schema, { config });

  return {
    workspace,
    nodes: () => workspace.ref.current[field].root.children as any[],
    view: async (mode = "surgical"): Promise<any> =>
      tools.viewRichText.execute!({ ref: field, mode } as any, opts),
    apply: async (input: Record<string, unknown>): Promise<any> =>
      tools.applyRichText.execute!({ ref: field, mode: "surgical", ...input } as any, opts),
    valid: async () =>
      validateLexical(
        workspace.ref.current[field],
        config,
        fields().find(({ name }) => name === field)
      ),
  };
}

const plain = (node: any): string =>
  node.type === "linebreak" ? "\n" : (node.text ?? (node.children ?? []).map(plain).join(""));
const cellTexts = (node: any): string[][] =>
  node.children.map((line: any) => line.children.map((entry: any) => plain(entry)));

const OMNI = "https://site.test/omni";
const TABLE =
  "| Plan | Price |\n| --- | ---: |\n| Basic | [10](https://site.test/p) |\n| Pro \\| Max | **20** |";
const CODE =
  'const a = [1](2);\n\n  if (a) {\n    // "<b>" stays\n  }\n# not a heading\n| no | table |';

describe("links typed as Markdown", () => {
  it.each([
    ["[a word](/x)", "a word", "/x"],
    ["[**bold** word](/x)", "bold word", "/x"],
    ["[a [b] c](/x)", "a [b] c", "/x"],
    ["[a\\]b](/x)", "a]b", "/x"],
    ["[snake_case_name](/x)", "snake_case_name", "/x"],
    ["[wiki](https://w.test/Foo_(bar))", "wiki", "https://w.test/Foo_(bar)"],
    ["[t](/x 'a title')", "t", "/x"],
    ['[t](</x y> "a title")', "t", "/x y"],
    ["[![alt text](/i.png)](/x)", "alt text", "/x"],
    ["[two\nlines](/x)", "two\nlines", "/x"],
  ])("reads the anchor and the address of %s", (markdown, anchor, url) => {
    const found = collectLinksInText(`See ${markdown} now`, "f");

    expect(found.map((link) => [link.text, link.url])).toEqual([[anchor, url]]);
    const inRichText = collectDocumentLinks(fields(), { plain: body(p(text(`See ${markdown}`))) });

    expect(inRichText).toEqual([
      { fieldRef: "plain", linkType: "custom", url, text: anchor, source: "markdown" },
    ]);
  });

  it("takes no link from code or from an image", () => {
    const value = "`[a](/x)` and ![b](/y)\n\n```\n[c](/z)\n```";

    expect(collectLinksInText(value, "f")).toEqual([]);
    expect(linksIn(body(p(text("[a](/x)", 16)), element("code", [text("[b](/y)")])))).toEqual([]);
  });

  it("finds one that is split over text nodes, and one whose address the editor linked", () => {
    const doc = {
      plain: body(
        p(text("See ["), text("bold", 1), text(` words](${OMNI}) here`)),
        p(text("And [omni]("), autolink(OMNI), text(") there"))
      ),
    };

    expect(linkInventory(fields(), doc as any, "d").links).toMatchObject([
      { text: "bold words", url: OMNI, source: "markdown", field: "plain" },
      { text: "omni", url: OMNI, source: "markdown", field: "plain" },
    ]);
  });

  it("gives a URL field the label next to it", () => {
    const doc = { buttons: [{ id: "a", label: "Read more", href: OMNI }] };

    expect(collectDocumentLinks(fields(), doc)).toMatchObject([
      { text: "Read more", url: OMNI, source: "urlField" },
    ]);
  });

  it("reports no damage when a new link is written next to a typed one", async () => {
    const field = open("plain", p(text(`Don't over-architect for [omnichannel](${OMNI}) yet.`)));
    const result = await field.apply({
      mode: "transform",
      segments: { 0: `Don't [over-architect](/new) for [omnichannel](${OMNI}) yet.` },
    });

    expect(result).toMatchObject({ ok: true, linksCreated: 2 });
    const { original, ref } = field.workspace;

    expect(describeChanges(fields(), original, ref.current)).toEqual([
      'plain: link added on "over-architect" -> /new',
      "plain: 1 link(s) typed as text became real links",
    ]);
    expect(findLinkIssues(fields(), original, ref.current).retargeted).toEqual([]);
  });

  it("reports no damage to that paragraph when the same edit adds other text", async () => {
    const field = open("plain", p(text(`Don't over-architect for [omnichannel](${OMNI}) yet.`)));

    await field.apply({
      edits: [
        {
          key: "0",
          action: "replace",
          expectedText: "over-architect",
          markdown: `Don't [over-architect](/new) for [omnichannel](${OMNI}) yet.\n\nA new line.`,
        },
      ],
    });
    const { original, ref } = field.workspace;
    const changes = describeChanges(fields(), original, ref.current);

    expect(changes).toContain('plain: text added "A new line."');
    expect(changes.join("\n")).not.toContain("Don't");
  });

  it("makes every typed link of a field real in one call, and keeps the formats", async () => {
    const field = open(
      "plain",
      p(text("See ["), text("bold", 1), text(` words](${OMNI}) here`)),
      element("heading", [text("And [omni]("), autolink(OMNI), text(")")], { tag: "h2" }),
      p(text("[**strong** one](/x) and [bad](javascript:x)"))
    );
    const result = await field.apply({ mode: "transform", convertLinks: true });

    expect(result).toMatchObject({ ok: true, linksCreated: 3 });
    const [first, second, third] = field.nodes();

    expect(first.children.map((node: any) => node.type)).toEqual(["text", "link", "text"]);
    expect(first.children[1].children.map((node: any) => [node.text, node.format])).toEqual([
      ["bold", 1],
      [" words", 0],
    ]);
    expect(second.children.map((node: any) => node.type)).toEqual(["text", "link"]);
    expect(third.children[0].children[0]).toMatchObject({ text: "strong", format: 1 });
    expect(plain(third)).toBe("strong one and [bad](javascript:x)");
    expect(await field.valid()).toMatchObject({ ok: true, validated: true });
    expect(
      describeChanges(fields(), field.workspace.original, field.workspace.ref.current)
    ).toEqual(["plain: 3 link(s) typed as text became real links"]);
    const again = await field.apply({ mode: "transform", convertLinks: true });

    expect(again.error).toContain("Nothing was written");
  });

  it("refuses a replace that drops a typed link, and unlinks one that is dead", async () => {
    const field = open("plain", p(text(`Read [omnichannel](${OMNI}) first.`)));
    const dropped = await field.apply({
      edits: [{ key: "0", action: "replace", markdown: "Read it first.", expectedText: "Read" }],
    });

    expect(dropped.error).toContain(OMNI);
    expect(unlinkByUrl(fields(), field.workspace.ref.current, new Set([OMNI]))).toBe(1);
    expect(plain(field.nodes()[0])).toBe("Read omnichannel first.");
  });

  it.each([
    ["Use [guide](docs/guide) here.", "Use [guide](/docs/guide) here."],
    ["Use [guide](docs/guide) here.", "Use guide here."],
    ["Call fn[0](arg) twice.", "Call it two times."],
  ])("lets a replace correct typed text with an unusable address: %s", async (before, markdown) => {
    const field = open("plain", p(text(before)));
    const result = await field.apply({
      edits: [{ key: "0", action: "replace", markdown, expectedText: before.slice(0, 4) }],
    });

    expect(result.error).toBeUndefined();
    expect(plain(field.nodes()[0])).toBe(markdown.replace("[guide](/docs/guide)", "guide"));
  });

  it("writes links with brackets, formats and balanced parentheses as link nodes", async () => {
    const field = open("plain", p(text("Start")));

    await field.apply({
      edits: [
        {
          key: "0",
          action: "insertAfter",
          markdown:
            "A [**b** c](https://w.test/Foo_(bar)) and [![pic](/i.png)](/x) and ![i](/i_a_.png)",
        },
      ],
    });
    const [, added] = field.nodes();
    const links = added.children.filter((node: any) => node.type === "link");

    expect(links.map((node: any) => [plain(node), node.fields.url])).toEqual([
      ["b c", "https://w.test/Foo_(bar)"],
      ["pic", "/x"],
    ]);
    expect(links[0].children[0]).toMatchObject({ text: "b", format: 1 });
    expect(plain(added)).toBe("A b c and pic and ![i](/i_a_.png)");
  });

  it("makes one link of a typed link whose words hold an address", async () => {
    const field = open(
      "plain",
      p(text("Go to [Visit "), autolink("https://w.test/q"), text(" today](https://w.test/q) now"))
    );

    expect(linksIn(field.workspace.ref.current.plain)).toMatchObject([
      { text: "Visit https://w.test/q today", url: "https://w.test/q" },
    ]);
    expect((await field.view()).content ?? JSON.stringify(await field.view())).not.toContain("[[");
    await field.apply({ mode: "transform", convertLinks: true });
    const [, link] = field.nodes()[0].children;

    expect(link.children.map((node: any) => node.type)).toEqual(["text", "text", "text"]);
    expect(plain(field.nodes()[0])).toBe("Go to Visit https://w.test/q today now");
  });

  it("keeps the link node that stands in typed brackets", async () => {
    const inner = element("link", [text("docs")], {
      fields: { url: "https://w.test/docs", linkType: "custom", newTab: false },
    });
    const field = open("plain", p(text("[See "), inner, text(" now](/x)")));

    expect(linksIn(field.workspace.ref.current.plain)).toMatchObject([
      { text: "docs", url: "https://w.test/docs" },
    ]);
    const result = await field.apply({ mode: "transform", convertLinks: true });

    expect(result.error).toContain("Nothing was written");
  });

  it("reads reference links, in text and in rich text", () => {
    const lines = ["See [the *docs*][1], [Guide][] and [guide].", "[1]: /doc 'T'", "[guide]: </g>"];
    const expected = [
      ["the docs", "/doc"],
      ["Guide", "/g"],
      ["guide", "/g"],
    ];
    const pairs = (links: any[]) => links.map((link) => [link.text, link.url]);

    for (const end of ["\n", "\r\n"])
      expect(pairs(collectLinksInText(lines.join(end), "f"))).toEqual(expected);
    expect(pairs(linksIn(body(...lines.map((line) => p(text(line))))))).toEqual(expected);
    expect(collectLinksInText("A [note] and [x][y].\n\n[note]: important", "f")).toEqual([]);
    expect(collectLinksInText("`[a][1]` ![b][1]\n\n[1]: /doc", "f")).toEqual([]);
  });

  it("converts reference links and drops only the definitions they used", async () => {
    const field = open(
      "plain",
      p(text("See [the docs][1] and ![pic][2].")),
      p(text("[1]: "), autolink(OMNI)),
      p(text("[2]: /i.png"), { type: "linebreak", version: 1 }, text("[3]: /unused"))
    );

    expect(linksIn(field.workspace.ref.current.plain)).toHaveLength(1);
    const result = await field.apply({ mode: "transform", convertLinks: true });

    expect(result).toMatchObject({ ok: true, linksCreated: 1 });
    expect(field.nodes().map(plain)).toEqual([
      "See the docs and ![pic][2].",
      "[2]: /i.png\n[3]: /unused",
    ]);
    expect(field.nodes()[0].children[1].fields.url).toBe(OMNI);
    expect(await field.valid()).toMatchObject({ ok: true });
  });

  it("writes a reference link as a link node in every mode", async () => {
    const markdown = "New [the docs][1] here.\n\n[1]: https://w.test/a_(b)\n\nLast.";
    const field = open("plain", p(text("Start")), p(text("[old]: /old")));

    await field.apply({ edits: [{ key: "0", action: "insertAfter", markdown }] });
    const [, added, last] = field.nodes();

    expect([plain(added), plain(last)]).toEqual(["New the docs here.", "Last."]);
    expect(added.children[1].fields.url).toBe("https://w.test/a_(b)");
    await field.apply({ mode: "transform", segments: { 0: "Start with [this][old]" } });
    expect(field.nodes()[0].children[1]).toMatchObject({ type: "link", fields: { url: "/old" } });
  });

  it("unlinks a reference link together with its definition", () => {
    const doc: any = {
      name: "Read [this][1] first.\n\n[1]: /dead\n\nEnd.",
      plain: body(p(text("Read [this][1] first.")), p(text("[1]: /dead"))),
    };

    expect(unlinkByUrl(fields(), doc, new Set(["/dead"]))).toBe(2);
    expect(doc.name).toBe("Read this first.\n\nEnd.");
    expect(doc.plain.root.children.map(plain)).toEqual(["Read this first."]);
  });

  it("keeps a real link that stands after a label in brackets", async () => {
    const source = () => p(text("[Source]: "), autolink(OMNI));
    const field = open("plain", p(text("Intro")), source());

    expect(linkInventory(fields(), field.workspace.ref.current, "d").links).toMatchObject([
      { text: OMNI, url: OMNI },
    ]);
    const dropped = await field.apply({
      edits: [
        { key: "1", action: "replace", expectedText: "Source", markdown: "Source was a report" },
      ],
    });

    expect(dropped.error).toContain(OMNI);
    unlinkByUrl(fields(), field.workspace.ref.current, new Set([OMNI]));
    expect(field.nodes().map(plain)).toEqual(["Intro", `[Source]: ${OMNI}`]);
    const used = open("plain", p(text("See [it][source].")), source());
    const lost = await used.apply({
      edits: [
        { key: "1", action: "replace", expectedText: "Source", markdown: "Source: a report" },
      ],
    });

    expect(lost.error).toContain(OMNI);
  });

  it("reads deeply nested brackets in no time, and a footnote as text", () => {
    const depth = 400;
    const started = performance.now();

    for (const target of ["](/x)", "][1]"]) {
      const nested = `${"[".repeat(depth)}a${target.repeat(depth)}\n\n[1]: /x`;

      expect(collectLinksInText(nested, "f")[0]).toMatchObject({ text: "a", url: "/x" });
      expect(linksIn(body(p(text(nested))))[0]).toMatchObject({ text: "a", url: "/x" });
    }

    expect(performance.now() - started).toBeLessThan(1000);
    expect(collectLinksInText("Claim[^1].\n\n[^1]: /note", "f")).toEqual([]);
  });

  it("keeps a definition that other text still names, also when agent text uses it", async () => {
    const field = open("plain", p(text("Start")));
    const markdown = "See [the docs][1] and ![pic][1].\n\n[1]: /doc";

    await field.apply({ edits: [{ key: "0", action: "insertAfter", markdown }] });
    expect(field.nodes().map(plain)).toEqual(["Start", "See the docs and ![pic][1].", "[1]: /doc"]);
  });

  it("names the inner field whose typed links convertLinks does not reach", async () => {
    const inner = { root: element("root", [p(text("A [word](/x)."))]) };
    const block = {
      type: "block",
      version: 2,
      format: "",
      fields: { id: "b1", blockType: "note", blockName: "", words: inner },
    };
    const field = open("rich", p(text("Start")), block);
    const outer = await field.apply({ mode: "transform", convertLinks: true });
    const [, ref] = /"(rich[^"]*words)"/u.exec(outer.error) ?? [];

    expect(ref).toBeDefined();
    expect(await field.apply({ ref, mode: "transform", convertLinks: true })).toMatchObject({
      linksCreated: 1,
    });
  });

  it("takes only the first definition of an id, and keeps the link in a later one", async () => {
    const [first, second] = ["https://w.test/first", "https://w.test/second"];
    const doc = () => [
      p(text("[Source]: "), autolink(first)),
      p(text("[Source]: "), autolink(second)),
      p(text("[Source]: internal interview")),
    ];
    const field = open("plain", ...doc());

    expect(linksIn(field.workspace.ref.current.plain).map(({ url }) => url)).toEqual([
      second,
      first,
    ]);
    await field.apply({ mode: "transform", convertLinks: true });
    expect(field.nodes().map(plain)).toEqual([`[Source]: ${second}`, "Source: internal interview"]);
    expect(field.nodes()[0].children[1]).toMatchObject({ type: "autolink" });
    const dead: any = {
      name: `[Source]: ${first}\n[Source]: ${second}\n\nSee [source].`,
      plain: body(...doc()),
    };

    unlinkByUrl(fields(), dead, new Set([first]));
    expect(dead.name).toBe(`[Source]: ${second}\n\nSee source.`);
    expect(linksIn(dead.plain).map(({ url }) => url)).toEqual([second]);
  });

  it("uses a definition that stands in the field already, and keeps it in a replace", async () => {
    const field = open("plain", p(text("See [it][ref].")), p(text("[ref]: "), autolink(OMNI)));

    await field.apply({
      edits: [{ key: "0", action: "insertAfter", markdown: "Also [here][ref]." }],
    });
    expect(field.nodes()[1].children[1]).toMatchObject({ type: "link", fields: { url: OMNI } });
    const replaced = await field.apply({
      edits: [
        {
          key: "2",
          action: "replace",
          expectedText: "[ref]:",
          markdown: `[ref]: ${OMNI}\n\nA new line.`,
        },
      ],
    });

    expect(replaced).toMatchObject({ ok: true });
  });

  it("resolves a repeated label the same way in every paragraph of a field", async () => {
    const [first, second] = ["https://w.test/first", "https://w.test/second"];
    const breakLine = { type: "linebreak", version: 1 };
    const content = () => [
      p(text("[Source]: "), autolink(first)),
      p(text("[Source]: "), autolink(second), breakLine, text("[Source]: internal interview")),
    ];
    const field = open("plain", ...content());
    const urls = () => new Set(linksIn(field.workspace.ref.current.plain).map(({ url }) => url));

    expect(urls()).toEqual(new Set([first, second]));
    await field.apply({ mode: "transform", convertLinks: true });
    expect(urls()).toEqual(new Set([first, second]));
    expect(field.nodes()).toHaveLength(1);
    expect(field.nodes()[0].children.map((node: any) => node.fields?.url ?? node.type)).toEqual([
      "text",
      second,
      "linebreak",
      first,
      "text",
    ]);
    const open2 = open("plain", ...content());
    const swapped = await open2.apply({
      edits: [
        { key: "0", action: "replace", expectedText: first, markdown: `[Source]: ${second}` },
      ],
    });

    expect(swapped.error).toContain(first);
    const typed = open(
      "plain",
      p(text("See [it][n].")),
      p(text("[n]: /doc is not here")),
      p(text("[n]: /doc"))
    );
    const lost = await typed.apply({
      edits: [{ key: "2", action: "replace", expectedType: "paragraph", markdown: "[n]: /other" }],
    });

    expect(lost.error).toContain("/doc");
  });

  it.each([".", ",", "?", ""])("takes the address without the %j after it", async (mark) => {
    const report = "https://w.test/report";
    const cases = [
      [p(text("See [it][1] now.")), p(text("[1]: "), autolink(report), text(mark))],
      [p(text("See [it][1] now.")), p(text(`[1]: ${report}${mark}`))],
      [p(text("[Source]: "), autolink(report), text(mark)), p(text("[Source]: internal."))],
      [p(text("See [it]("), autolink(report), text(")."))],
    ];

    for (const content of cases) {
      const field = open("plain", ...content);
      const urls = () => linksIn(field.workspace.ref.current.plain).map(({ url }) => url);

      expect(urls()).toEqual([report]);
      await field.apply({ mode: "transform", convertLinks: true });
      expect(urls()).toEqual([report]);
      expect(JSON.stringify(field.nodes())).not.toContain("autolink");
    }
  });

  it("keeps the exact address of a link node, and the words that touch it", async () => {
    const exact = element("autolink", [text("https://w.test/a")], {
      fields: { url: "https://w.test/a/", linkType: "custom", newTab: false },
    });
    const field = open("plain", p(text("See [it][1].")), p(text("[1]: "), exact));

    expect(linksIn(field.workspace.ref.current.plain)).toMatchObject([
      { text: "it", url: "https://w.test/a/" },
    ]);
    await field.apply({ mode: "transform", convertLinks: true });
    expect(field.nodes()).toHaveLength(1);
    expect(field.nodes()[0].children[1].fields.url).toBe("https://w.test/a/");
    const words = open("plain", p(text("See [it][1].")), p(text("[1]: "), exact, text("-remark")));

    expect((await words.apply({ mode: "transform", convertLinks: true })).error).toBeDefined();
    expect(plain(words.nodes()[1])).toContain("-remark");
  });

  it("takes the address of a link from its own place, not from the title or the label", async () => {
    const old = () => autolink("https://old.test");
    const docs = "https://w.test/docs";
    const cases = [
      [p(text(`Read [it](${docs} "Moved from `), old(), text(' last year") now.'))],
      [
        p(
          text("Read ["),
          text("it"),
          text("]("),
          autolink(docs),
          text(' "From '),
          old(),
          text('").')
        ),
      ],
      [p(text("Read [it][1].")), p(text(`[1]: ${docs} "From `), old(), text('"'))],
      [
        p(text("Read [it][1].")),
        p(text("[1]: "), autolink(docs), text(' "From '), old(), text('"')),
      ],
    ];

    for (const content of cases) {
      const field = open("plain", ...content);
      const links = () =>
        linksIn(field.workspace.ref.current.plain).map((link) => [link.text, link.url]);

      expect(links()).toEqual([
        ["it", docs],
        ["https://old.test", "https://old.test"],
      ]);
      await field.apply({ mode: "transform", convertLinks: true });
      expect(links()).toEqual([["it", docs]]);
      const { original, ref } = field.workspace;

      expect(describeChanges(fields(), original, ref.current).join("\n")).toContain("old.test");
    }
  });

  it("unlinks an address and keeps the other link of its title", () => {
    const other = autolink("https://other.test");
    const doc: any = { plain: body(p(text('See [it](/dead "or '), other, text('") now.'))) };

    unlinkByUrl(fields(), doc, new Set(["/dead"]));
    expect(plain(doc.plain.root.children[0])).toBe("See it https://other.test now.");
    expect(linksIn(doc.plain)).toMatchObject([{ url: "https://other.test" }]);
  });

  it("reads an address that goes on after the link the editor made of it", async () => {
    const [half, rest] = ["https://w.test/@48.85", ",2.35,15z"];
    const reference = open(
      "plain",
      p(text("See [the map][1].")),
      p(text("[1]: "), autolink(half), text(rest))
    );
    const inline = open("plain", p(text("See [the map]("), autolink(half), text(`${rest}).`)));

    for (const field of [reference, inline]) {
      expect(linksIn(field.workspace.ref.current.plain)).toMatchObject([
        { text: "the map", url: half + rest },
      ]);
      await field.apply({ mode: "transform", convertLinks: true });
      expect(field.nodes()[0].children[1].fields.url).toBe(half + rest);
    }
  });

  it("takes the exact address of a link node in an inline link", async () => {
    const node = element("autolink", [text("www.w.test/a")], {
      fields: { url: "https://www.w.test/a", linkType: "custom", newTab: false },
    });
    const field = open("plain", p(text("See [it]("), node, text(").")));

    await field.apply({ mode: "transform", convertLinks: true });
    expect(field.nodes()[0].children[1]).toMatchObject({
      type: "link",
      fields: { url: "https://www.w.test/a" },
      children: [{ text: "it" }],
    });
  });

  it("lets new text define an id again, and a definition stay in its paragraph", async () => {
    const field = open("plain", p(text("See [it][n].")), p(text("[n]: "), autolink("/old")));
    const kept = await field.apply({
      edits: [
        {
          key: "1",
          action: "replace",
          expectedType: "paragraph",
          expectedText: "[n]:",
          markdown: "[n]: /old",
        },
        { key: "0", action: "insertAfter", markdown: "Then [that][n].\n\n[n]: /new" },
      ],
    });

    expect(kept).toMatchObject({ ok: true });
    expect(field.nodes()[1].children[1].fields.url).toBe("/new");
    const other = await field.apply({
      edits: [
        {
          key: "2",
          action: "replace",
          expectedType: "paragraph",
          expectedText: "[n]:",
          markdown: "[n]: /x",
        },
      ],
    });

    expect(other.error).toContain("/old");
  });

  it("counts the link node that stands in or against typed Markdown", () => {
    const real = (url: string, words = url) =>
      element("link", [text(words)], { fields: { url, linkType: "custom", newTab: false } });
    const listed = (...children: unknown[]) => linksIn(body(p(...children))).map(({ url }) => url);

    expect(listed(text("[a](https://w.test/"), real("/real", "words"), text(")"))).toEqual([
      "/real",
    ]);
    expect(listed(text("[a](https://w.test/"), autolink(OMNI), text(")"))).toEqual([OMNI]);
    expect(listed(text("["), real(OMNI), text("](/x)"))).toEqual([OMNI]);
    expect(listed(text('[a](/x "see '), real("/y", "words"), text('")'))).toEqual(["/y"]);
    const unused = [text("["), real(OMNI), text("][n]"), { type: "linebreak", version: 1 }];

    expect(listed(...unused, text("[n]: "), autolink("https://w.test/n"))).toEqual([
      OMNI,
      "https://w.test/n",
    ]);
    const doc: any = { plain: body(p(text("[see "), real("/x", "words"), text("](/x)"))) };

    unlinkByUrl(fields(), doc, new Set(["/x"]));
    expect(plain(doc.plain.root.children[0])).toBe("see words");
    expect(linksIn(doc.plain)).toEqual([]);
  });

  it("lets no address run over a link node that touches it", async () => {
    const link = element("link", [text("words")], {
      fields: { url: "/real", linkType: "custom", newTab: false },
    });
    const field = open("plain", p(text("See [a][n].")), p(text(`[n]: ${OMNI}`), link));

    expect(linksIn(field.workspace.ref.current.plain)).toMatchObject([{ url: "/real" }]);
    const result = await field.apply({ mode: "transform", convertLinks: true });

    expect(result.error).toContain("Nothing was written");
  });

  it("ends a label at a blank line, and takes no link out of the label of an image", () => {
    expect(collectLinksInText("[a\n\nb](/x)", "f")).toEqual([]);
    expect(collectLinksInText("![a [b](/x) c](/i.png)", "f")).toEqual([]);
  });
});

describe("a Markdown table", () => {
  const insert = {
    edits: [{ key: "0", action: "insertAfter", markdown: `Before\n\n${TABLE}\n\nAfter` }],
  };

  it("becomes the table of an editor that has one, with every cell", async () => {
    const field = open("rich", p(text("Start")));

    expect(await field.apply(insert)).toMatchObject({ ok: true });
    const [, before, added, after] = field.nodes();

    expect([plain(before), plain(after)]).toEqual(["Before", "After"]);
    expect(cellTexts(added)).toEqual([
      ["Plan", "Price"],
      ["Basic", "10"],
      ["Pro | Max", "20"],
    ]);
    expect(added.children[0].children[0].headerState).toBe(1);
    expect(added.children[1].children[1].children[0].format).toBe("right");
    expect(added.children[1].children[1].children[0].children[0].type).toBe("link");
    expect(added.children[2].children[1].children[0].children[0].format).toBe(1);
    expect(await field.valid()).toMatchObject({ ok: true, validated: true });
    expect((await field.view()).content).toContain(TABLE);
  });

  it("stays in full as text where the editor has none, and the person is told", async () => {
    const field = open("plain", p(text("Start")));
    const result = await field.apply(insert);

    expect(result.keptAsText).toEqual([expect.stringContaining('"plain" has no table')]);
    expect(field.nodes().some((node) => node.type === "table")).toBe(false);
    const kept = field.nodes()[2];

    expect(plain(kept).split("\n")).toEqual([
      "| Plan | Price |",
      "| --- | ---: |",
      "| Basic | 10 |",
      "| Pro \\| Max | 20 |",
    ]);
    expect(kept.children.find((node: any) => node.type === "link").fields.url).toBe(
      "https://site.test/p"
    );
    const { workspace } = field;

    expect(keptNotes(workspace.keptAsText, workspace.ref.current)).toHaveLength(1);
    expect(keptNotes(workspace.keptAsText, { plain: body(p(text("Start"))) })).toEqual([]);
  });

  it("keeps the cells and settings an edit does not touch", async () => {
    const field = open(
      "rich",
      table(
        row(cell("Plan", { headerState: 1 }), cell("Price", { headerState: 1 })),
        row(cell("Basic", { backgroundColor: "#eee" }), element("tablecell", [p(text("10", 8))])),
        row(cell("Pro"), cell("20", { backgroundColor: "#ddd" }))
      )
    );
    const { content } = await field.view();

    expect(content).toContain("| Plan | Price |\n| --- | --- |\n| Basic | 10 |\n| Pro | 20 |");
    const result = await field.apply({
      edits: [
        {
          key: "0",
          action: "replace",
          expectedType: "table",
          markdown: "| Plan | Price |\n|---|---|\n| Basic | 10 |\n| Team | 15 |\n| Pro | 25 |",
        },
      ],
    });

    expect(result.error).toBeUndefined();
    const [edited] = field.nodes();

    expect(cellTexts(edited)).toEqual([
      ["Plan", "Price"],
      ["Basic", "10"],
      ["Team", "15"],
      ["Pro", "25"],
    ]);
    expect(edited.colWidths).toEqual([120, 240]);
    expect(edited.children[1].children[0].backgroundColor).toBe("#eee");
    expect(edited.children[1].children[1].children[0].children[0].format).toBe(8);
    expect(await field.valid()).toMatchObject({ ok: true, validated: true });
  });

  const replaceTable = async (before: unknown, markdown: string) => {
    const field = open("rich", before);
    const edit = { key: "0", action: "replace", expectedType: "table", markdown };

    expect((await field.apply({ edits: [edit] })).error).toBeUndefined();
    expect(await field.valid()).toMatchObject({ ok: true, validated: true });

    return field.nodes()[0].children.map((line: any) => line.children) as any[][];
  };
  const states = (cells: any[][]) => cells.map((line) => line.map((entry) => entry.headerState));
  const formats = (cells: any[][]) =>
    cells.map((line) => line.map((entry) => entry.children[0].format));
  const aligned = (value: string, format: string, headerState = 0) =>
    element("tablecell", [{ ...p(text(value)), format }], { headerState });

  it("keeps a cell with several paragraphs when the cell next to it changes", async () => {
    const long = element("tablecell", [p(text("one")), p(text("two", 8))], { headerState: 0 });
    const alone = await replaceTable(table(row(long, cell("x"))), "| one<br>two | y |");

    expect(alone[0][0]).toEqual(long);
    expect(plain(alone[0][1])).toBe("y");
    const moved = await replaceTable(
      table(row(cell("A"), cell("B")), row(long, cell("x"))),
      "| A | B |\n| new | row |\n| one<br>two | x |"
    );

    expect(moved[2][0]).toEqual(long);
  });

  it("keeps the settings of equal cells and rows in their places", async () => {
    const red = cell("x", { backgroundColor: "red" });
    const blue = cell("x", { backgroundColor: "blue" });
    const cells = await replaceTable(table(row(red, blue)), "| y | x |");

    expect(cells[0].map((entry) => entry.backgroundColor)).toEqual(["red", "blue"]);
    const rows = await replaceTable(
      table(row(red, cell("z")), row(blue, cell("z"))),
      "| y | z |\n| x | z |"
    );

    expect(rows.map(([entry]) => entry.backgroundColor)).toEqual(["red", "blue"]);
  });

  it("saves a new header row and a new alignment, and keeps the cells", async () => {
    const before = () =>
      table(row(cell("A"), cell("B")), row(cell("1", { backgroundColor: "red" }), cell("2")));
    const header = await replaceTable(before(), "| A | B |\n|---|---|\n| 1 | 2 |");

    expect(states(header)).toEqual([
      [1, 1],
      [0, 0],
    ]);
    expect(header[1][0].backgroundColor).toBe("red");
    const right = await replaceTable(before(), "| A | B |\n|---|---:|\n| 1 | 2 |");

    expect(formats(right)).toEqual([
      ["", "right"],
      ["", "right"],
    ]);
  });

  it("moves the header to a new first row, and keeps a header column", async () => {
    const before = table(
      row(cell("A", { headerState: 3 }), cell("B", { headerState: 1 })),
      row(cell("1", { headerState: 2 }), cell("2"))
    );
    const after = await replaceTable(before, "| N | M |\n|---|---|\n| A | B |\n| 1 | 2 |");

    expect(states(after)).toEqual([
      [1, 1],
      [2, 0],
      [2, 0],
    ]);
  });

  it("changes only the alignment that the new Markdown changes", async () => {
    const before = () =>
      table(
        row(aligned("A", "", 1), aligned("", "right", 1)),
        row(aligned("1", "center"), aligned("2", "right"))
      );
    const word = await replaceTable(before(), "| A |  |\n| --- | ---: |\n| 3 | 2 |");

    expect(formats(word)).toEqual([
      ["", "right"],
      ["center", "right"],
    ]);
    const cleared = await replaceTable(before(), "| A |  |\n| --- | --- |\n| 1 | 2 |");

    expect(formats(cleared)).toEqual([
      ["", ""],
      ["center", ""],
    ]);
    const swapped = await replaceTable(
      table(row(aligned("1", "center"), aligned("2", "right"))),
      "| 2 | 1 |"
    );

    expect(formats(swapped)).toEqual([["right", "center"]]);
  });

  it("loses no cell without a clear order, and goes when the order is clear", async () => {
    const field = open(
      "rich",
      table(row(cell("A"), cell("B")), row(cell("C"), cell("D"))),
      p(text("End"))
    );
    const shorter = { key: "0", action: "replace", markdown: "| A | B |\n|---|---|" };
    const refused = await field.apply({ edits: [{ ...shorter, expectedType: "table" }] });

    expect(refused.error).toContain('"C", "D"');
    const meant = await field.apply({
      edits: [{ ...shorter, expectedType: "table", expectedText: "C" }],
    });

    expect(meant.error).toBeUndefined();
    expect(cellTexts(field.nodes()[0])).toEqual([["A", "B"]]);
    const removed = await field.apply({
      edits: [{ key: "0", action: "remove", expectedType: "table" }],
    });

    expect(removed.error).toBeUndefined();
    expect(field.nodes()).toHaveLength(1);
  });

  it("refuses to rewrite a table Markdown cannot carry, and shows its text", async () => {
    const field = open("rich", table(row(cell("Wide", { colSpan: 2 })), row(cell("C"), cell("D"))));

    expect((await field.view()).content).toContain("Wide");
    const result = await field.apply({
      edits: [
        {
          key: "0",
          action: "replace",
          expectedType: "table",
          markdown: "| Wide | |\n|---|---|\n| C | E |",
        },
      ],
    });

    expect(result.error).toContain('mode:"transform"');
    expect(cellTexts(field.nodes()[0])).toEqual([["Wide"], ["C", "D"]]);
  });
});

describe("a Markdown code block", () => {
  const insert = {
    edits: [
      { key: "0", action: "insertAfter", markdown: `Before\n\n\`\`\`ts\n${CODE}\n\`\`\`\n\nAfter` },
    ],
  };

  it("becomes the code block of the editor, and never an embed", async () => {
    const field = open("rich", p(text("Start")));

    expect((await field.apply(insert)).keptAsText).toBeUndefined();
    const added = field.nodes()[2];

    expect(added.fields).toMatchObject({ blockType: "sample", syntax: "typescript", source: CODE });
    expect(added.fields.id).toMatch(/^[0-9a-f]{24}$/u);
    expect(field.nodes()).toHaveLength(4);
    expect(await field.valid()).toMatchObject({ ok: true, validated: true });
    expect((await field.view()).content).toContain(`\`\`\`typescript\n${CODE}\n\`\`\``);
  });

  it("becomes the code block that Payload ships", async () => {
    const field = open("premade", p(text("Start")));

    await field.apply(insert);
    expect(field.nodes()[2].fields).toMatchObject({
      blockType: "Code",
      language: "typescript",
      code: CODE,
    });
  });

  it.each(["plain", "embeds"] as const)(
    "stays in full as text in the field %s, and the person is told",
    async (name) => {
      const field = open(name, p(text("Start")));
      const result = await field.apply(insert);

      expect(result.keptAsText).toEqual([expect.stringContaining("no code block")]);
      const kept = field.nodes()[2];

      expect(kept.type).toBe("paragraph");
      expect(plain(kept)).toBe(CODE);
      expect(kept.children[0].format).toBe(16);
    }
  );

  it.each([
    ["embed formats", ["html", "markdown"], false],
    ["formats that a page runs", ["html", "css", "javascript"], false],
    ["locales", ["en", "de", "cs", "ts"], false],
    ["countries", ["rs", "py", "md", "sh"], false],
    ["currencies", ["usd", "eur", "php"], false],
    ["short names of languages", ["js", "ts"], true],
    ["languages next to formats", ["html", "css", "typescript"], true],
  ])("takes a block with a choice of %s for a code block: %j %s", (_, options, taken) => {
    const block = {
      slug: "part",
      fields: [
        { name: "kind", type: "select", options },
        { name: "content", type: "code" },
      ],
    };
    const sampleCode = "<script>alert(1)</script>";
    const { nodes, kept } = fitElements(
      { name: "words", type: "richText", blocks: [block] } as any,
      [codeElement(sampleCode, "html")]
    );

    expect(nodes[0].type).toBe(taken ? "block" : "paragraph");
    if (!taken) expect(kept[0].note).toContain("no code block");
  });

  it("keeps the other fields of the block when its code is replaced", async () => {
    const field = open("rich", {
      type: "block",
      version: 2,
      format: "",
      fields: { id: "b1", blockType: "sample", syntax: "bash", file: "run.sh", source: "ls" },
    });
    const edit = { key: "0", action: "replace", expectedType: "block" };

    expect(
      (await field.apply({ edits: [{ ...edit, markdown: "```\nls -la\n\npwd\n```" }] })).error
    ).toBeUndefined();
    expect(field.nodes()[0].fields).toEqual({
      id: "b1",
      blockType: "sample",
      syntax: "bash",
      file: "run.sh",
      source: "ls -la\n\npwd",
    });
    const prose = await field.apply({ edits: [{ ...edit, markdown: "No code." }] });

    expect(prose.error).toContain('"block"');
  });

  it("says when the block has no such language", async () => {
    const field = open("rich", p(text("Start")));
    const result = await field.apply({
      edits: [{ key: "0", action: "insertAfter", markdown: "~~~cobol\nMOVE A TO B.\n~~~" }],
    });

    expect(result.keptAsText[0]).toContain('"cobol"');
    expect(field.nodes()[1].fields).toMatchObject({ syntax: "plaintext", source: "MOVE A TO B." });
  });

  it("reads code with Windows line ends, in an insert and in a replace", async () => {
    const field = open("rich", p(text("Start")));
    const fence = (lines: string[]) => ["```ts", ...lines, "```"].join("\r\n");

    const inserted = await field.apply({
      edits: [
        {
          key: "0",
          action: "insertAfter",
          markdown: `Before\r\n\r\n${fence(["let a;", "", "let b;"])}\r\n\r\nAfter`,
        },
      ],
    });

    expect(inserted.keptAsText).toBeUndefined();
    expect(field.nodes().map((node) => node.type)).toEqual([
      "paragraph",
      "paragraph",
      "block",
      "paragraph",
    ]);
    expect(field.nodes()[2].fields.source).toBe("let a;\n\nlet b;");
    await field.apply({
      edits: [
        {
          key: "2",
          action: "replace",
          expectedType: "block",
          markdown: fence(["let c;", "let d;"]),
        },
      ],
    });
    expect(field.nodes()).toHaveLength(4);
    expect(field.nodes()[2].fields.source).toBe("let c;\nlet d;");
    const plainField = open("plain", p(text("Start")));
    const kept = await plainField.apply({
      edits: [{ key: "0", action: "insertAfter", markdown: fence(["let a;"]) }],
    });

    expect(JSON.stringify(kept)).toContain("no code block");
    expect(plain(plainField.nodes()[1])).toBe("let a;");
  });

  it("says nothing about an empty code block", async () => {
    const field = open("plain", p(text("Start")));
    const result = await field.apply({
      edits: [{ key: "0", action: "insertAfter", markdown: "Text\n\n```js\n```" }],
    });

    expect(result).toMatchObject({ ok: true });
    expect(JSON.stringify(result)).not.toContain("no code block");
  });
});

describe("the content editor of the chat", () => {
  it("reports content that stayed text to the person, with the saved draft", async () => {
    let doc: any = { id: 1, name: "n", plain: body(p(text("Start"))), _status: "draft" };
    const io: any = {
      transports: () => ({ read: "local", write: "local", create: "local" }),
      lockRefusal: async () => null,
      read: async () => ({ doc: structuredClone(doc) }),
      write: async (_target: unknown, { patch }: any) => {
        doc = { ...doc, ...patch };

        return { doc: structuredClone(doc) };
      },
      list: async () => ({ docs: [], totalDocs: 0, totalPages: 1 }),
    };
    const call = (toolName: string, input: unknown) => ({
      type: "tool-call",
      toolCallId: toolName,
      toolName,
      input: JSON.stringify(input),
    });
    const steps = [
      call("applyRichText", {
        ref: "plain",
        mode: "surgical",
        edits: [{ key: "0", action: "insertAfter", markdown: TABLE }],
      }),
      call("finishEdit", { summary: "Added." }),
    ];
    const count = (total: number) => ({ total, noCache: total, cacheRead: 0, cacheWrite: 0 });
    const model = new MockLanguageModelV3({
      doGenerate: async ({ responseFormat }: any) =>
        ({
          content:
            responseFormat?.type === "json"
              ? [{ type: "text", text: '{"approved":true,"reason":"ok"}' }]
              : [steps.shift() ?? { type: "text", text: "done" }],
          finishReason: { unified: "tool-calls", raw: undefined },
          usage: { inputTokens: count(1), outputTokens: { total: 1, text: 1, reasoning: 0 } },
          warnings: [],
        }) as any,
    });
    const tools: any = createContentEditorTools({ io, schema, config, model } as any);
    const result = await tools.editContent.execute(
      { collection: "entries", id: "1", instruction: "Add the plans." },
      opts
    );

    expect(result.issues).toContainEqual(expect.stringContaining('"plain" has no table'));
    expect(result.summary).toContain("no table");
    expect(plain(doc.plain.root.children[1])).toContain("| Plan | Price |");
  });
});

describe("the other ways to write Markdown", () => {
  it("append and a changed entry write reference links as links", async () => {
    const workspace: any = {
      ref: { current: { id: 1, plain: body(p(text("Start")), p(text("[old]: /old"))) } },
      collection: "entries",
    };

    workspace.original = structuredClone(workspace.ref.current);
    const tools: any = createDocumentRewriteTools(workspace, schema);
    const { token } = await tools.readDocumentText.execute({}, opts);

    await tools.applyDocumentText.execute(
      {
        token,
        text: { 1: "Start with [this][old]" },
        append: { plain: "And [that][new] or [this][old] too.\n\n[new]: /new" },
      },
      opts
    );
    const nodes = workspace.ref.current.plain.root.children;
    const targets = nodes.flatMap((node: any) =>
      node.children.flatMap((child: any) => (child.type === "link" ? [child.fields.url] : []))
    );

    expect(targets).toEqual(["/old", "/new", "/old"]);
    expect(plain(nodes.at(-1))).toBe("And that or this too.");
  });

  it("append sends a table and code to the mode that can write them", async () => {
    const workspace: any = {
      ref: { current: { id: 1, name: "n", rich: body(p(text("Start"))) } },
      collection: "entries",
    };

    workspace.original = structuredClone(workspace.ref.current);
    const tools: any = createDocumentRewriteTools(workspace, schema);

    for (const markdown of [TABLE, `Text\n\n\`\`\`ts\na\n\nb\n\`\`\``]) {
      const { token } = await tools.readDocumentText.execute({}, opts);
      const result = await tools.applyDocumentText.execute(
        { token, append: { rich: markdown } },
        opts
      );

      expect(JSON.stringify(result)).toContain("insertAfter");
      expect(workspace.ref.current.rich.root.children).toHaveLength(1);
    }
  });

  it.each(["rich", "plain"] as const)("import keeps tables and code in %s", async (name) => {
    vi.mocked(safeFetch).mockResolvedValue({
      res: new Response(
        `<html><head><title>T</title></head><body><article><p>Intro</p>
        <table><thead><tr><th>Plan</th><th>Price</th></tr></thead>
        <tbody><tr><td> Basic
          plan</td><td><a href="/p">10</a></td></tr></tbody></table>
        <pre><code class="language-ts">if (a) {

  b();
}
</code></pre></article></body></html>`,
        { status: 200 }
      ),
      finalUrl: "https://site.test/a",
    });
    const create = vi.fn(async (_target: unknown, { data }: any) => ({ doc: { id: 5, ...data } }));
    const tool = createImportArticleTool(
      { create, transports: () => ({ create: "local" }) } as any,
      schema
    );
    const result: any = await tool.execute!(
      { url: "https://site.test/a", collection: "entries", bodyField: name },
      opts
    );
    const [, grid, code] = (create.mock.calls[0][1].data as any)[name].root.children;

    if (name === "rich") {
      expect(cellTexts(grid)).toEqual([
        ["Plan", "Price"],
        ["Basic plan", "10"],
      ]);
      expect(grid.children[0].children[0].headerState).toBe(1);
      expect(code.fields).toMatchObject({ syntax: "typescript", source: "if (a) {\n\n  b();\n}" });
      expect(result.warnings ?? []).toEqual([]);
    } else {
      expect(plain(grid)).toBe("| Plan | Price |\n| --- | --- |\n| Basic plan | 10 |");
      expect(plain(code)).toBe("if (a) {\n\n  b();\n}");
      expect(result.warnings).toEqual([
        expect.stringContaining("no table"),
        expect.stringContaining("no code block"),
      ]);
    }
  });

  it("the MCP layer writes them and names what stayed text", async () => {
    const stored = {
      id: 1,
      rich: body(p(text("Start"))),
      plain: body(p(text("Start"))),
      _status: "draft",
    };
    const update = vi.fn(async ({ data }: any) => ({ ...stored, ...data }));
    const req: any = {
      user: { id: 7 },
      payload: {
        config,
        update,
        find: async () => ({ docs: [], totalPages: 1, totalDocs: 0 }),
        findByID: async () => structuredClone(stored),
      },
    };
    const wrapped: any = withContentAgent({ collections: { entries: { enabled: true } } });

    await wrapped.overrideAuth(req, async () => ({
      id: 3,
      user: { id: 7 },
      entries: { find: true, create: true, update: true },
    }));
    const tool = wrapped.mcp.tools.find(({ name }: any) => name === "editDocument");
    const markdown = `${TABLE}\n\n\`\`\`ts\nlet a;\n\`\`\``;
    const answer = await tool.handler(
      {
        collection: "entries",
        id: 1,
        operations: [
          { type: "insertText", ref: "rich", markdown },
          { type: "insertText", ref: "plain", markdown },
        ],
      },
      req,
      {}
    );
    const out = JSON.parse(answer.content[0].text);

    expect(out.status).toBe("savedWithIssues");
    expect(out.issues).toEqual([
      expect.stringContaining('"plain" has no table'),
      expect.stringContaining('"plain" has no code block'),
    ]);
    const { data } = update.mock.calls[0][0];

    expect(data.rich.root.children.map((node: any) => node.type)).toEqual([
      "paragraph",
      "table",
      "block",
    ]);
  });
});
