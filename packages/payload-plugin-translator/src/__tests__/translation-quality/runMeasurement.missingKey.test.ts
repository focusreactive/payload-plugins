import { describe, expect, it, vi } from "vitest";
import { runMeasurement } from "./runMeasurement.js";

describe("a measurement never starts without OPENAI_API_KEY", () => {
  it.each([
    ["unset", {}],
    ["empty", { OPENAI_API_KEY: "" }],
  ])(
    "refuses when the key is %s, naming the variable, before any model is connected",
    async (_, env) => {
      const connect = vi.fn();

      await expect(runMeasurement({ argv: [], env, connect })).rejects.toThrow("OPENAI_API_KEY");
      expect(connect).not.toHaveBeenCalled();
    }
  );
});
