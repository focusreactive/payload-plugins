import { asObject } from "../../core/kernel/utils/asObject.js";
import { readJson } from "../../core/kernel/utils/readJson.js";
import {
  decodeSegments,
  markTokensOf,
} from "../../translation-providers/shared/wire/inlineMarks.js";

export function keepsMarkTokens(source: string, answer: string): boolean {
  const sent = markTokensOf(source);
  const answered = markTokensOf(answer);
  return sent.length === answered.length && sent.every((token, at) => token === answered[at]);
}

const markedSectionOf = (json: string): Record<string, unknown> => {
  return asObject(asObject(readJson(json)).marked);
};

const markOrderOf = (encoded: unknown): string | null => {
  if (typeof encoded !== "string") return null;
  const decoded = decodeSegments(encoded);
  return decoded.ok ? decoded.segments.map((segment) => segment.id).join(",") : null;
};

export function marksReordered(sentSections: string, reply: string): boolean {
  const sent = markedSectionOf(sentSections);
  const answered = markedSectionOf(reply);
  return Object.entries(sent).some(([key, encoded]) => {
    const before = markOrderOf(encoded);
    const after = markOrderOf(answered[key]);
    return before !== null && after !== null && before !== after;
  });
}
