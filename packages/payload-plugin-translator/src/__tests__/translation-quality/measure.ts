import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connectOpenAI } from "./connectOpenAI.js";
import { messageChain } from "./messageChain.js";
import { redact } from "./redact.js";
import { runMeasurement } from "./runMeasurement.js";

const OUTPUT_FOLDER = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../.translation-quality"
);

const errorText = (thrown: unknown): string => {
  const text = messageChain(thrown);
  const apiKey = process.env.OPENAI_API_KEY;
  return apiKey ? redact(text, apiKey) : text;
};

try {
  const { rows, savedRepliesText } = await runMeasurement({
    argv: process.argv.slice(2),
    env: process.env,
    connect: connectOpenAI,
  });
  console.table(rows);

  mkdirSync(OUTPUT_FOLDER, { recursive: true });
  const file = path.join(OUTPUT_FOLDER, `${new Date().toISOString().replaceAll(":", "-")}.json`);
  writeFileSync(file, savedRepliesText);
  process.stdout.write(`Saved replies: ${path.relative(process.cwd(), file)}\n`);
} catch (thrown) {
  console.error(errorText(thrown));
  process.exitCode = 1;
}
