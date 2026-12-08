import { describe, expect, it } from "vitest";
import type { AskModel } from "../../translation-providers/shared/AskModel.provider.js";
import { CORPUS } from "./corpus.js";
import { echoingModel } from "./echoingModel.js";
import { runMeasurement } from "./runMeasurement.js";

const BREAKS: Record<number, (encoded: string) => string> = {
  0: (encoded) => encoded.replace(/<2>[^<]*<\/2>/u, ""),
  1: (encoded) => `${encoded}<1>again</1>`,
  2: (encoded) => `${encoded}<9>stray</9>`,
  3: (encoded) => encoded.replace("</1>", ""),
  4: (encoded) => encoded.replaceAll(/>[^<]*</gu, "><"),
};

const firstTwoDocumentsBroken = (): AskModel => {
  let call = 0;
  return async (request) => {
    call += 1;
    if (call === 1) {
      const keys = Object.keys(JSON.parse(request.userContent).marked);
      return echoingModel({
        marked: (encoded, key) => BREAKS[keys.indexOf(key)]?.(encoded) ?? encoded,
      })(request);
    }
    if (call === 2) {
      return echoingModel({ plain: (value) => value.replaceAll("<", "[") })(request);
    }
    return echoingModel()(request);
  };
};

const thirdDocumentOfSecondLanguageThrows = (): AskModel => {
  let call = 0;
  return async (request) => {
    call += 1;
    if (call === CORPUS.length + 3) throw new Error("socket hang up");
    return echoingModel()(request);
  };
};

const measured = () => {
  return runMeasurement({
    argv: ["--models=breaks,throws", "--languages=fr,de"],
    env: { OPENAI_API_KEY: "sk-test" },
    connect: async (_, model) =>
      model === "breaks" ? firstTwoDocumentsBroken() : thirdDocumentOfSecondLanguageThrows(),
  });
};

const clean = {
  "paragraphs usable": "99/99",
  "missing-segment": 0,
  "repeated-segment": 0,
  "unknown-segment": 0,
  malformed: 0,
  "no-text": 0,
  other: 0,
  "call failed": 0,
  "plain untouched": "9/9",
};

describe("a measurement counts each failure in its own column", () => {
  it("tallies one of each segment failure, an altered plain value and a thrown call", async () => {
    const { rows } = await measured();

    expect(rows).toEqual([
      {
        model: "breaks",
        language: "fr",
        ...clean,
        "paragraphs usable": "94/99",
        "missing-segment": 1,
        "repeated-segment": 1,
        "unknown-segment": 1,
        malformed: 1,
        "no-text": 1,
        "plain untouched": "8/9",
      },
      { model: "breaks", language: "de", ...clean },
      { model: "throws", language: "fr", ...clean },
      {
        model: "throws",
        language: "de",
        ...clean,
        "paragraphs usable": "88/99",
        "call failed": 12,
        "plain untouched": "8/9",
      },
    ]);
  });
});
