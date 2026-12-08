import type { AskModel } from "../../translation-providers/shared/AskModel.provider.js";
import { CORPUS } from "./corpus.js";
import type { Judgement } from "./Judgement.types.js";
import { judgeDocument } from "./judgeDocument.js";
import type { Connect, Measurement } from "./Measurement.types.js";
import { readRunOptions } from "./runOptions.js";
import type { Row } from "./Row.types.js";
import { isWorthKeeping, savedRepliesText } from "./savedReplies.js";
import type { SavedReply } from "./SavedReply.types.js";
import { tally } from "./tally.js";

const MISSING_KEY_MESSAGE =
  "OPENAI_API_KEY is not set. The measurement calls OpenAI and costs money, so it never runs without a key.\n" +
  "Run it with the key in the environment: bun --env-file=<path to a .env holding OPENAI_API_KEY> run eval:translation";

const measureLanguage = async (
  model: string,
  language: string,
  ask: AskModel
): Promise<{ row: Row; saved: SavedReply[] }> => {
  const judgements: Judgement[] = [];
  const saved: SavedReply[] = [];
  for (const document of CORPUS) {
    const judgement = await judgeDocument(document, language, ask);
    judgements.push(judgement);
    if (isWorthKeeping(judgement)) {
      const { verdicts, answer } = judgement;
      saved.push({ model, language, document: document.number, verdicts, answer });
    }
  }
  return { row: tally(model, language, judgements), saved };
};

export async function runMeasurement(args: {
  argv: readonly string[];
  env: Readonly<Record<string, string | undefined>>;
  connect: Connect;
}): Promise<Measurement> {
  const apiKey = args.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error(MISSING_KEY_MESSAGE);

  const { models, languages } = readRunOptions(args.argv);
  const rows: Row[] = [];
  const saved: SavedReply[] = [];

  for (const model of models) {
    const ask = await args.connect(apiKey, model);
    for (const language of languages) {
      const measured = await measureLanguage(model, language, ask);
      rows.push(measured.row);
      saved.push(...measured.saved);
    }
  }

  return { rows, savedRepliesText: savedRepliesText(saved, apiKey) };
}
