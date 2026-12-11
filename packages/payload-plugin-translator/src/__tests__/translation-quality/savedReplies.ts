import { z } from "zod";
import type { AskModel } from "../../translation-providers/shared/AskModel.provider.js";
import type { Answer, FieldFailure, Judgement } from "./Judgement.types.js";
import { redact } from "./redact.js";
import type { SavedReply } from "./SavedReply.types.js";

const KNOWN_FAILURES: Record<FieldFailure, true> = {
  "missing-segment": true,
  "unknown-segment": true,
  "repeated-segment": true,
  "no-text": true,
  "wrong-kind": true,
  malformed: true,
  refused: true,
  untranslatable: true,
  "not-answered": true,
  "too-long": true,
  "call-failed": true,
};

const failure = z.custom<FieldFailure>(
  (value) => typeof value === "string" && Object.hasOwn(KNOWN_FAILURES, value)
);

const savedReplies: z.ZodType<SavedReply[]> = z.array(
  z.object({
    model: z.string(),
    language: z.string(),
    document: z.number().int().positive(),
    verdicts: z.record(z.string(), z.array(failure)),
    answer: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("reply"), text: z.string() }).strict(),
      z.object({ kind: z.literal("error"), message: z.string() }).strict(),
    ]),
  })
);

export function isWorthKeeping(judgement: Judgement): boolean {
  const failed = Object.values(judgement.verdicts).some((failures) => failures.length > 0);
  return failed || judgement.marksReordered;
}

export function savedRepliesText(replies: readonly SavedReply[], apiKey: string): string {
  return redact(`${JSON.stringify(replies, null, 2)}\n`, apiKey);
}

export function readSavedReplies(text: string): SavedReply[] {
  return savedReplies.parse(JSON.parse(text));
}

export function replaying(answer: Answer): AskModel {
  return async () => {
    if (answer.kind === "error") throw new Error(answer.message);
    return answer.text;
  };
}
