import { parseArgs } from "node:util";

const DEFAULT_MODELS = ["gpt-5.4-mini", "gpt-4o-mini"];
const DEFAULT_LANGUAGES = ["fr", "de", "ja"];

const listOf = (name: string, flag: string | undefined, fallback: string[]): string[] => {
  if (flag === undefined) return fallback;
  const items = flag
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  if (items.length === 0) {
    throw new Error(
      `--${name} names nothing: list at least one, or leave the flag out for the defaults`
    );
  }
  return items;
};

export function readRunOptions(argv: readonly string[]): { models: string[]; languages: string[] } {
  const { values } = parseArgs({
    args: [...argv],
    strict: true,
    options: { models: { type: "string" }, languages: { type: "string" } },
  });
  return {
    models: listOf("models", values.models, DEFAULT_MODELS),
    languages: listOf("languages", values.languages, DEFAULT_LANGUAGES),
  };
}
