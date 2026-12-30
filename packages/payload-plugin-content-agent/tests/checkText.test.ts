import { describe, expect, it, vi } from "vitest";
import { MockLanguageModelV4 } from "ai/test";
import { createCheckTextTools } from "../src/agent/tools/checkText.js";
import {
  buildEditorInstructionsNote,
  buildMainInstructionsNote,
} from "../src/agent/instructions.js";
import type { AgentInstruction, InstructionScope } from "../src/types.js";

const block = (scope: InstructionScope): AgentInstruction => ({
  label: scope,
  scope,
  instruction: `RULE-${scope}`,
});

const sentence = (starts: string, breaks = "rule") => ({
  starts,
  does: "states a fact",
  breaks,
  problem: breaks && "why",
});

const answering = (sentences: object[], missing: object[] = []) =>
  new MockLanguageModelV4({
    doGenerate: async () =>
      ({
        content: [{ type: "text", text: JSON.stringify({ sentences, missing }) }],
        finishReason: { unified: "stop", raw: "stop" },
        usage: {
          inputTokens: { total: 7, noCache: 7, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 3, text: 3, reasoning: 0 },
        },
        warnings: [],
      }) as any,
  });

const toolOf = (model: any, extra: object = {}): any =>
  (createCheckTextTools({ model, instructions: [block("writing")], ...extra }) as any).checkText;

const texts = [{ name: "excerpt", text: "A CMS **stores** content.\nBelow, we compare both." }];
const call = { toolCallId: "c", messages: [] };

describe("checkText", () => {
  it.each([
    [[], false],
    [["review"], false],
    [["always"], true],
    [["writing"], true],
    [["translation"], true],
  ] as [InstructionScope[], boolean][])(
    "exists exactly when a prompt names it: %s",
    (scopes, exists) => {
      const instructions = scopes.map(block);

      expect("checkText" in createCheckTextTools({ model: answering([]), instructions })).toBe(
        exists
      );
      for (const note of [
        buildMainInstructionsNote({ instructions, losses: [] }),
        buildEditorInstructionsNote(instructions),
      ])
        expect(note.includes("`checkText`")).toBe(exists);
    }
  );

  it("shows the reader the rules, the texts and the words of the person", async () => {
    const model = answering([]);
    const instructions = (["always", "writing", "translation", "review"] as const).map(block);

    expect(
      await toolOf(model, { instructions, personMessage: "No voice here." }).execute(
        { texts },
        call
      )
    ).toEqual({ ok: true, faults: [] });
    const prompt = JSON.stringify(model.doGenerateCalls[0].prompt);

    for (const words of ["RULE-always", "RULE-writing", "RULE-translation", "No voice here."])
      expect(prompt).toContain(words);
    expect(prompt).toContain("Below, we compare both.");
    expect(prompt).not.toContain("RULE-review");
  });

  it("returns the faults and asks for a rewrite, and drops a sentence the text does not hold", async () => {
    const model = answering([
      sentence("Below, we compare"),
      sentence("stores content"),
      sentence("In short"),
      sentence("A CMS stores", ""),
    ]);
    const result = await toolOf(model).execute({ texts }, call);

    expect(result.ok).toBe(false);
    expect(result.faults.map((fault: any) => fault.sentence)).toEqual([
      "Below, we compare",
      "stores content",
    ]);
    expect(result.next).toContain("call checkText again");
  });

  it.each(["Below, we … compare both", "“Below”, we", "**below,** we compare", "stores... both."])(
    "finds a sentence that the reader retyped: %s",
    async (quote) => {
      expect(
        (await toolOf(answering([sentence(quote)])).execute({ texts }, call)).faults
      ).toHaveLength(1);
    }
  );

  it("keeps a fault for something that is missing", async () => {
    const lack = { instruction: "rule", problem: "no link" };

    expect(await toolOf(answering([], [lack])).execute({ texts }, call)).toMatchObject({
      ok: false,
      faults: [lack],
    });
  });

  it("names a sentence that only one of the readers found, once, and survives a failed reader", async () => {
    const answers = [answering([sentence("Below, we")]), answering([sentence("Below, we")])];
    let calls = 0;
    const model = new MockLanguageModelV4({
      doGenerate: async (options: any) => {
        const answer = answers[calls++];

        if (!answer) throw new Error("no answer");

        return answer.doGenerate(options);
      },
    });
    const result = await toolOf(model).execute({ texts }, call);

    expect(calls).toBe(3);
    expect(result.faults).toHaveLength(1);

    let reader = 0;
    const last = new MockLanguageModelV4({
      doGenerate: async (options: any) =>
        answering(++reader === 3 ? [sentence("Below, we")] : []).doGenerate(options),
    });

    expect((await toolOf(last).execute({ texts }, call)).ok).toBe(false);
  });

  it("ends the rewrites after the third check", async () => {
    const tool = toolOf(answering([sentence("Below")]));

    await tool.execute({ texts }, call);
    await tool.execute({ texts }, call);
    expect((await tool.execute({ texts }, call)).next).toContain("do not check again");
  });

  it("says that nothing was checked when the model fails", async () => {
    const model = new MockLanguageModelV4({
      doGenerate: async () => {
        throw new Error("no answer");
      },
    });
    const record = vi.fn(async () => {});
    const result = await toolOf(model, {
      telemetry: { record },
      conversationId: "c",
    }).execute({ texts }, call);

    expect(result.error).toContain("do not say that the texts were checked");
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ agentId: "text-checker", success: false })
    );
  });

  it("records what a check used", async () => {
    const record = vi.fn(async () => {});

    await toolOf(answering([sentence("Below"), sentence("not there")]), {
      telemetry: { record },
      conversationId: "c",
    }).execute({ texts }, call);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        inputTokens: 7,
        outputTokens: 3,
        metadata: expect.objectContaining({ faults: 1, dropped: 1 }),
      })
    );
  });
});
