import { describe, expect, it } from "vitest";
import {
  canEncodeSegments,
  decodeSegments,
} from "../../translation-providers/shared/wire/inlineMarks.js";
import { CORPUS, PARAGRAPH_FIELDS, PLAIN_FIELD } from "./corpus.js";
import { echoingModel } from "./echoingModel.js";
import { judgeDocument } from "./judgeDocument.js";
import { PLAIN_VALUES, SENTENCES } from "./sentences.js";

const sentSections = async (): Promise<string[]> => {
  const sent: string[] = [];
  const echo = echoingModel();
  for (const document of CORPUS) {
    await judgeDocument(document, "fr", async (request) => {
      sent.push(request.userContent);
      return echo(request);
    });
  }
  return sent;
};

const segmentCounts = (sections: string): number[] => {
  const { marked } = JSON.parse(sections) as { marked: Record<string, string> };
  return Object.values(marked).map((encoded) => {
    const decoded = decodeSegments(encoded);
    return decoded.ok ? decoded.segments.length : 0;
  });
};

describe("the corpus keeps its fixed shape", () => {
  it("holds 33 distinct sentences", () => {
    const whole = SENTENCES.map(({ lead, focus, tail }) => lead + focus + tail);
    expect(new Set(whole).size).toBe(33);
  });

  it("groups 9 documents of 11 paragraphs and 1 plain value", () => {
    expect(CORPUS).toHaveLength(9);
    for (const document of CORPUS) {
      expect(Object.keys(document.data).sort()).toEqual([...PARAGRAPH_FIELDS, PLAIN_FIELD].sort());
    }
  });

  it("holds 9 plain values the plugin calls mark-like", () => {
    expect(PLAIN_VALUES).toHaveLength(9);
    for (const value of PLAIN_VALUES) {
      expect(canEncodeSegments([{ id: 1, text: value }])).toBe(false);
    }
  });

  it("sends 99 marked paragraphs, each sentence in shapes of 3, 2 and 4 segments", async () => {
    const counts = (await sentSections()).flatMap(segmentCounts);

    expect(counts).toHaveLength(99);
    expect(counts.filter((count) => count === 3)).toHaveLength(33);
    expect(counts.filter((count) => count === 2)).toHaveLength(33);
    expect(counts.filter((count) => count === 4)).toHaveLength(33);
  });
});
