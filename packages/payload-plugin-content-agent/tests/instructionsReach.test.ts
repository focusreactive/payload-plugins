// Which model gets which editorial instructions, read from the prompts of a whole chat turn.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { runAgent } from "../src/agent/index.js";
import { MAX_INSTRUCTION_CHARS, MAX_INSTRUCTIONS_TOTAL_CHARS } from "../src/agent/instructions.js";
import * as mcpClient from "../src/agent/mcpClient.js";
import type { AgentInstruction, InstructionsOption, SchemaContext } from "../src/types.js";
import { openPayload, pluginOptions } from "./harness.js";

const schema: any = {
  globals: [],
  collections: [
    {
      slug: "pages",
      fields: [{ name: "title", type: "text", localized: true }],
      hasVersions: true,
      hasDrafts: true,
      hasAuth: false,
      timestamps: true,
    },
  ],
  locales: ["en", "de"],
  defaultLocale: "en",
};

const { locales: _locales, defaultLocale: _default, ...oneLanguage } = schema;

const RULES = {
  always: "RULE-ALWAYS",
  writing: "RULE-WRITING",
  review: "RULE-REVIEW",
  translation: "RULE-TRANSLATION",
} as const;

const blocks: AgentInstruction[] = Object.entries(RULES).map(([scope, instruction]) => ({
  label: `Block ${scope}`,
  scope: scope as AgentInstruction["scope"],
  instruction,
}));

const finish = (unified: "stop" | "tool-calls") => ({
  type: "finish",
  finishReason: { unified, raw: unified },
  usage: {
    inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 1, text: 1, reasoning: 0 },
  },
});

const answer = [
  { type: "text-start", id: "t" },
  { type: "text-delta", id: "t", delta: "ok" },
  { type: "text-end", id: "t" },
  finish("stop"),
];

const systemOf = (prompt: any[]): string =>
  prompt
    .filter((message) => message.role === "system")
    .map((message) => String(message.content))
    .join("\n");

/** One chat turn. The main model makes `call`, if any, and each sub-agent sets the title. */
async function turn(
  option: InstructionsOption | undefined,
  call?: [string, object],
  site: SchemaContext = schema
) {
  const answers = call
    ? [
        [
          { type: "tool-call", toolCallId: "c", toolName: call[0], input: JSON.stringify(call[1]) },
          finish("tool-calls"),
        ],
        answer,
      ]
    : [answer];
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [{ type: "stream-start", warnings: [] }, ...answers.shift()!] as any,
      }),
    }),
  });
  const edits: [string, object][] = [
    ["setValues", { edits: [{ ref: "title", value: "New" }] }],
    ["finishEdit", { summary: "done" }],
  ];
  const subagentModel = new MockLanguageModelV4({
    doGenerate: async () => {
      const [toolName, args] = edits.shift() ?? [];

      return {
        content: toolName
          ? [{ type: "tool-call", toolCallId: toolName, toolName, input: JSON.stringify(args) }]
          : [{ type: "text", text: "{}" }],
        warnings: [],
        ...finish(toolName ? "tool-calls" : "stop"),
      } as any;
    },
  });
  let page: Record<string, unknown> = { id: "1", title: "Old" };
  const response = await runAgent({
    messages: [{ id: "m", role: "user", parts: [{ type: "text", text: "Rewrite the title." }] }],
    payload: {
      ...openPayload(site),
      findByID: async () => page,
      update: async ({ data }: any) => (page = { ...page, ...data }),
    } as any,
    user: { id: 1, collection: "users" } as any,
    schema: site,
    options: pluginOptions({ model, subagentModel, instructions: option }),
    memory: null,
  });

  await response.text();

  return {
    reviewer: String(
      subagentModel.doGenerateCalls
        .map(({ prompt }) => JSON.stringify(prompt))
        .find((prompt) => prompt.includes("Do the changes match the task")) ?? null
    ),
    checks: subagentModel.doGenerateCalls
      .map(({ prompt }) => JSON.stringify(prompt))
      .filter((prompt) => prompt.includes("You check texts against")),
    offered: [model.doStreamCalls[0], subagentModel.doGenerateCalls[0]].map((request) =>
      (request?.tools ?? []).map(({ name }) => name)
    ),
    main: systemOf(model.doStreamCalls[0].prompt),
    stable: String(model.doStreamCalls[0].prompt[0].content),
    editor: JSON.stringify(subagentModel.doGenerateCalls[0]?.prompt ?? null),
  };
}

const from = (instructions: AgentInstruction[]): InstructionsOption => ({
  source: async () => instructions,
});

beforeEach(() => {
  for (const method of ["log", "warn", "error"] as const)
    vi.spyOn(console, method).mockImplementation(() => undefined);
  vi.spyOn(mcpClient, "getMcpTools").mockResolvedValue({});
});

afterEach(() => vi.restoreAllMocks());

describe("the instructions reach every model that writes", () => {
  it("the main agent, which writes in the chat, in new documents and in short fields", async () => {
    const { main } = await turn(from(blocks));

    expect(main).toContain(RULES.always);
    expect(main).toContain(RULES.writing);
    expect(main).toContain(RULES.translation);
    expect(main).not.toContain(RULES.review);
  });

  it("in the cached part of the prompt", async () => {
    const { stable } = await turn(from(blocks));

    expect(stable).toContain(RULES.writing);
  });

  it("the editor of a document", async () => {
    const { editor } = await turn(from(blocks), [
      "editContent",
      { collection: "pages", id: "1", instruction: "Rewrite the title." },
    ]);

    expect(editor).toContain(RULES.always);
    expect(editor).toContain(RULES.writing);
    expect(editor).not.toContain(RULES.review);
  });

  it("the editor that translates on a site without locales, through editContent", async () => {
    const { editor } = await turn(
      from(blocks),
      ["editContent", { collection: "pages", id: "1", instruction: "Translate it to German." }],
      oneLanguage
    );

    expect(editor).toContain(RULES.translation);
  });

  it("the hand-off rule names no tool, because a site can lack it", async () => {
    const { main } = await turn(from(blocks));
    const handOff = main.split("\n").find((line) => line.includes("The content editor gets"));

    expect(handOff).not.toMatch(/translateContent|editContent/u);
  });

  it("the editor of a translation", async () => {
    const { editor } = await turn(from(blocks), [
      "translateContent",
      { collection: "pages", id: "1", to: "de" },
    ]);

    expect(editor).toContain(RULES.always);
    expect(editor).toContain(RULES.writing);
    expect(editor).toContain(RULES.translation);
  });

  it.each([
    ["translateContent", { to: "de" }, schema],
    ["editContent", { instruction: "Translate it to German." }, oneLanguage],
  ] as [string, object, SchemaContext][])(
    "the reviewer of a translation through %s",
    async (tool, input, site) => {
      const { reviewer } = await turn(
        from(blocks),
        [tool, { collection: "pages", id: "1", ...input }],
        site
      );

      expect(reviewer).toContain(RULES.always);
      expect(reviewer).toContain(RULES.review);
      expect(reviewer).toContain(RULES.translation);
      expect(reviewer).not.toContain(RULES.writing);
    }
  );

  it("says who can make an exception, to every model", async () => {
    const prompts = await turn(from(blocks), [
      "editContent",
      { collection: "pages", id: "1", instruction: "Rewrite the title." },
    ]);

    for (const prompt of [prompts.main, prompts.editor, prompts.reviewer]) {
      expect(prompt).toContain("Only the person you work for can make an exception");
      expect(prompt).toContain("never make an exception");
    }
  });

  it("offers both writers the check of a text, and only with instructions", async () => {
    const edit: [string, object] = [
      "editContent",
      { collection: "pages", id: "1", instruction: "Rewrite the title." },
    ];

    for (const names of (await turn(from(blocks), edit)).offered)
      expect(names).toContain("checkText");
    for (const names of (await turn(undefined, edit)).offered)
      expect(names).not.toContain("checkText");
  });

  it("has the text of the main agent read by the model of the sub-agents, with the rules", async () => {
    const { checks } = await turn(from(blocks), [
      "checkText",
      { texts: [{ name: "title", text: "A new title" }] },
    ]);

    expect(checks).toHaveLength(3);
    for (const check of checks) {
      expect(check).toContain(RULES.writing);
      expect(check).toContain("A new title");
      expect(check).toContain("Rewrite the title.");
    }
  });

  it("asks both writers to check their text against every rule", async () => {
    const { main, editor } = await turn(from(blocks), [
      "editContent",
      { collection: "pages", id: "1", instruction: "Rewrite the title." },
    ]);

    for (const prompt of [main, editor]) expect(prompt).toContain("rule by rule");
    expect(main).toContain("The content editor gets these instructions word for word");
    expect(editor).not.toContain("The content editor gets these instructions");
  });

  it("adds nothing to the prompt of a site without instructions", async () => {
    const without = await turn(undefined);
    const empty = await turn(from([]));

    for (const { main } of [without, empty]) {
      expect(main).not.toContain("# Editorial instructions");
      expect(main).not.toContain("rule by rule");
    }
  });
});

describe("instructions that do not reach the agent are not lost in silence", () => {
  const block = (label: string, chars: number): AgentInstruction => ({
    label,
    scope: "writing",
    instruction: "x".repeat(chars),
  });

  it("a block over the limit is cut, and the agent knows which", async () => {
    const { main } = await turn(from([block("Long voice", MAX_INSTRUCTION_CHARS + 1)]));

    expect(main).toMatch(/"Long voice" is cut/u);
  });

  it("a block after the total limit is left out, and the agent knows which", async () => {
    const full = Array.from(
      { length: MAX_INSTRUCTIONS_TOTAL_CHARS / MAX_INSTRUCTION_CHARS },
      (_, i) => block(`Part ${i}`, MAX_INSTRUCTION_CHARS)
    );
    const { main } = await turn(from([...full, block("Late", 10), block("Later", 10)]));

    expect(main).toMatch(/"Late" is left out/u);
    expect(main).toMatch(/"Later" is left out/u);
  });

  it("a failed read is named", async () => {
    const { main } = await turn({
      source: async () => {
        throw new Error("no such table");
      },
    });

    expect(main).toContain("could not be read");
    expect(main).not.toContain("no such table");
  });

  it("says nothing when every block arrived", async () => {
    const { main } = await turn(from(blocks));

    expect(main).not.toContain("did not reach you");
  });
});
