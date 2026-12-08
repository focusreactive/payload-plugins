import { describe, expect, it } from "vitest";
import { readRunOptions } from "./runOptions.js";

describe("the models and languages of a run", () => {
  it("default to two models and three languages", () => {
    expect(readRunOptions([])).toEqual({
      models: ["gpt-5.4-mini", "gpt-4o-mini"],
      languages: ["fr", "de", "ja"],
    });
  });

  it("are only the given ones when flags name them", () => {
    expect(readRunOptions(["--models=gpt-4o-mini", "--languages=fr, pt"])).toEqual({
      models: ["gpt-4o-mini"],
      languages: ["fr", "pt"],
    });
  });

  it.each([["--models="], ["--languages= , "]])(
    "refuse %s, a flag that names nothing, rather than measure nothing",
    (flag) => {
      const name = flag.slice(0, flag.indexOf("="));

      expect(() => readRunOptions([flag])).toThrow(name);
    }
  );

  it("refuse a flag they do not know", () => {
    expect(() => readRunOptions(["--repeat=3"])).toThrow("--repeat");
  });
});
