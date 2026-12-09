import { describe, expect, it } from "vitest";

import { assertCallBudgetIsHonest } from "../../../testing/index.js";
import { readCallBudget } from "../../../core/translation-pipeline/model/index.js";
import { createTranslationProvider } from "../../shared/index.js";
import { OPENAI_CALL_BUDGET } from "../OpenAICallBudget.js";

describe("OPENAI_CALL_BUDGET", () => {
  it("ships a budget for each structured-output envelope", () => {
    expect(Object.keys(OPENAI_CALL_BUDGET).sort()).toEqual(["json_object", "json_schema"]);
  });

  it("holds the strict envelope to the lower entry ceiling, since only it declares a schema", () => {
    expect(OPENAI_CALL_BUDGET.json_schema.maxEntries).toBeLessThan(
      OPENAI_CALL_BUDGET.json_object.maxEntries
    );
  });

  it("measures both envelopes in the same characters", () => {
    expect(OPENAI_CALL_BUDGET.json_schema.maxCharacters).toBe(
      OPENAI_CALL_BUDGET.json_object.maxCharacters
    );
  });

  it("ships a budget the splitter accepts", () => {
    expect(readCallBudget(OPENAI_CALL_BUDGET.json_schema)).toEqual(OPENAI_CALL_BUDGET.json_schema);
    expect(readCallBudget(OPENAI_CALL_BUDGET.json_object)).toEqual(OPENAI_CALL_BUDGET.json_object);
  });
});

const askModel = async () => {
  return "{}";
};

describe("a provider built from the factory", () => {
  it("carries the budget it was given", () => {
    const provider = createTranslationProvider({
      askModel,
      capabilities: { callBudget: OPENAI_CALL_BUDGET.json_schema },
    });

    expect(provider.capabilities?.callBudget).toEqual(OPENAI_CALL_BUDGET.json_schema);
  });

  it("carries no budget when none was given, so nothing divides its calls", () => {
    expect(createTranslationProvider({ askModel }).capabilities).toBeUndefined();
  });
});

describe.each(Object.entries(OPENAI_CALL_BUDGET))("the %s budget OpenAI ships", (_, callBudget) => {
  assertCallBudgetIsHonest(
    "passes the suite the host is told to run",
    createTranslationProvider({
      askModel: async ({ userContent }) => userContent,
      capabilities: { callBudget },
    }),
    { sourceLng: "en", targetLng: "de" }
  );
});
