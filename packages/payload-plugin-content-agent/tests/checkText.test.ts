import { describe, expect, it, vi } from "vitest";
import { MockLanguageModelV4 } from "ai/test";
import { createCheckTextTools } from "../src/agent/tools/checkText.js";
import {
  buildEditorInstructionsNote,
  buildMainInstructionsNote,
} from "../src/agent/instructions.js";
import { createTurnBudget } from "../src/agent/turnBudget.js";
import type { AgentInstruction, InstructionScope } from "../src/types.js";

const block = (scope: InstructionScope): AgentInstruction => ({
  label: scope,
  scope,
  instruction: `RULE-${scope}`,
});

const sentence = (starts: string, problem = "why") => ({
  starts,
  does: "states a fact",
  instruction: "rule",
  problem,
  breaks: true,
});
const clean = (starts: string, word = "") => ({
  ...sentence(starts, word),
  instruction: word,
  breaks: false,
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
      clean("A CMS stores"),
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

  it.each(["", "none", "no", "keine"])(
    "takes the verdict from its own field, whatever a clean sentence says: '%s'",
    async (word) => {
      expect(await toolOf(answering([clean("Below, we", word)])).execute({ texts }, call)).toEqual({
        ok: true,
        faults: [],
      });
    }
  );

  it("keeps the fault of one reader when the others find the same sentence clean", async () => {
    let reader = 0;
    const model = new MockLanguageModelV4({
      doGenerate: async (options: any) =>
        answering([
          ++reader === 1 ? sentence("Below, we", "It announces.") : clean("Below, we", "none"),
        ]).doGenerate(options),
    });

    expect((await toolOf(model).execute({ texts }, call)).faults).toEqual([
      { sentence: "Below, we", instruction: "rule", problem: "It announces." },
    ]);
  });

  it("counts the failed checks anew after a clean one, and adds the tokens to the budget", async () => {
    let checks = 0;
    const model = new MockLanguageModelV4({
      doGenerate: async (options: any) =>
        answering(Math.floor(checks++ / 3) === 2 ? [] : [sentence("Below")]).doGenerate(options),
    });
    const budget = createTurnBudget(0);
    const tool = toolOf(model, { budget });
    const results = [];

    for (let i = 0; i < 6; i++) results.push(await tool.execute({ texts }, call));
    expect(results.map(({ ok }) => ok)).toEqual([false, false, true, false, false, false]);
    expect(results.map(({ next }) => next?.includes("do not check these texts again"))).toEqual([
      false,
      false,
      undefined,
      false,
      false,
      true,
    ]);
    expect(budget.spent).toBe(6 * 3 * 10);
  });

  it("ends the rewrites after the third failed check", async () => {
    const tool = toolOf(answering([sentence("Below")]));

    await tool.execute({ texts }, call);
    await tool.execute({ texts }, call);
    expect((await tool.execute({ texts }, call)).next).toContain("do not check these texts again");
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
