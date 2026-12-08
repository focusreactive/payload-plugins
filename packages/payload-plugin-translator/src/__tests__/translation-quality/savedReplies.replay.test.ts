import { beforeAll, describe, expect, it } from "vitest";
import type {
  AskModel,
  ModelRequest,
} from "../../translation-providers/shared/AskModel.provider.js";
import { CORPUS } from "./corpus.js";
import type { CorpusDocument } from "./Corpus.types.js";
import { echoingModel } from "./echoingModel.js";
import type { Verdicts } from "./Judgement.types.js";
import { judgeDocument } from "./judgeDocument.js";
import { runMeasurement } from "./runMeasurement.js";
import { readSavedReplies, replaying } from "./savedReplies.js";
import type { SavedReply } from "./SavedReply.types.js";

type Edit = (encoded: string) => string;

const reversedMarks: Edit = (encoded) => {
  const parts = [...encoded.matchAll(/<(\d+)>[^<]*<\/\1>|<\d+\/>|[^<]+/gu)].map(([part]) => part);
  return parts.reverse().join("");
};

const editingMarked = (edits: Record<number, Edit>): AskModel => {
  return async (request) => {
    const keys = Object.keys(JSON.parse(request.userContent).marked);
    return echoingModel({
      marked: (encoded, key) => edits[keys.indexOf(key)]?.(encoded) ?? encoded,
    })(request);
  };
};

const BREAKS_BY_CALL: Record<number, AskModel> = {
  1: editingMarked({
    0: (encoded) => encoded.replace(/<2>[^<]*<\/2>/u, ""),
    1: (encoded) => `${encoded}<9>stray</9>`,
  }),
  3: editingMarked(Object.fromEntries(Array.from({ length: 11 }, (_, at) => [at, reversedMarks]))),
  14: editingMarked({
    0: (encoded) => `${encoded}<1>again</1>`,
    2: (encoded) => encoded.replace("</1>", ""),
  }),
};

const THROWS_BY_CALL: Record<number, string> = { 2: "socket hang up", 16: "rate limited" };

const breaking = (): AskModel => {
  let call = 0;
  return async (request) => {
    call += 1;
    return (BREAKS_BY_CALL[call] ?? echoingModel())(request);
  };
};

const throwing = (): AskModel => {
  let call = 0;
  return async (request) => {
    call += 1;
    const message = THROWS_BY_CALL[call];
    if (message !== undefined) throw new Error(message);
    return echoingModel()(request);
  };
};

const savedByRun = async (): Promise<SavedReply[]> => {
  const { savedRepliesText } = await runMeasurement({
    argv: ["--models=breaks,throws", "--languages=fr,de"],
    env: { OPENAI_API_KEY: "sk-test" },
    connect: async (_, model) => (model === "breaks" ? breaking() : throwing()),
  });
  return readSavedReplies(savedRepliesText);
};

const placeOf = (entry: SavedReply): string => {
  return `${entry.model}/${entry.language}/${entry.document}/${entry.answer.kind}`;
};

const failureCodesOf = (verdicts: Verdicts): string[] => {
  return Object.values(verdicts).flat().sort();
};

const corpusDocument = (number: number): CorpusDocument => {
  const document = CORPUS.find((candidate) => candidate.number === number);
  if (!document) throw new Error(`the corpus has no document ${number}`);
  return document;
};

const REQUESTS: ModelRequest[] = [
  {
    systemPrompt: "Translate into French.",
    userContent: JSON.stringify({ marked: {}, plain: { "0": "Hello" } }),
    responseSchema: {},
  },
  {
    systemPrompt: "Translate into German.",
    userContent: JSON.stringify({ marked: { "0": "<1>Good</1> morning" }, plain: {} }),
    responseSchema: { type: "object" },
  },
  {
    systemPrompt: "",
    userContent: "",
    responseSchema: {},
  },
];

const rejectionOf = async (pending: Promise<string>): Promise<unknown> => {
  return pending.then(
    () => "resolved",
    (thrown: unknown) => thrown
  );
};

describe("a run's saved replies, read back from their file, replay to the verdicts that run saved", () => {
  let entries: SavedReply[] = [];
  beforeAll(async () => {
    entries = await savedByRun();
  });

  it("keeps one entry per document worth keeping, of both answer kinds, across models, languages and documents", () => {
    expect(entries.map(placeOf).sort()).toEqual([
      "breaks/de/5/reply",
      "breaks/fr/1/reply",
      "breaks/fr/3/reply",
      "throws/de/7/error",
      "throws/fr/2/error",
    ]);
  });

  it("keeps the failure codes of more than one failed field in one document", () => {
    const codesAt = (place: string): string[] => {
      const entry = entries.find((candidate) => placeOf(candidate) === place);
      return entry ? failureCodesOf(entry.verdicts) : [];
    };

    expect({
      "breaks/fr/1/reply": codesAt("breaks/fr/1/reply"),
      "breaks/de/5/reply": codesAt("breaks/de/5/reply"),
    }).toEqual({
      "breaks/fr/1/reply": ["missing-segment", "unknown-segment"],
      "breaks/de/5/reply": ["malformed", "repeated-segment"],
    });
  });

  it("replays every entry, with no client, to verdicts deep-equal to the saved ones", async () => {
    const replayed = await Promise.all(
      entries.map(async (entry) => {
        const judgement = await judgeDocument(
          corpusDocument(entry.document),
          entry.language,
          replaying(entry.answer)
        );
        return { place: placeOf(entry), verdicts: judgement.verdicts };
      })
    );

    expect(entries).toHaveLength(5);
    expect(replayed).toEqual(
      entries.map((entry) => ({ place: placeOf(entry), verdicts: entry.verdicts }))
    );
  });

  it("replays the entry kept only for its reordered marks to a reply that still reorders them", async () => {
    const reordered = entries.find((entry) => placeOf(entry) === "breaks/fr/3/reply");
    if (!reordered) throw new Error("the run kept no entry for its reordered marks");

    const judgement = await judgeDocument(
      corpusDocument(reordered.document),
      reordered.language,
      replaying(reordered.answer)
    );

    expect({
      savedFailures: failureCodesOf(reordered.verdicts),
      replayedReordered: judgement.marksReordered,
    }).toEqual({ savedFailures: [], replayedReordered: true });
  });

  it("writes a readable empty list when the run keeps nothing", async () => {
    const { savedRepliesText } = await runMeasurement({
      argv: ["--models=echo", "--languages=fr"],
      env: { OPENAI_API_KEY: "sk-test" },
      connect: async () => echoingModel(),
    });

    expect(readSavedReplies(savedRepliesText)).toEqual([]);
  });
});

describe("a replaying model answers as the saved answer did", () => {
  it("resolves every call, whatever the request, to a saved reply's text", async () => {
    const ask = replaying({ kind: "reply", text: '{"marked":{},"plain":{"0":"Bonjour"}}' });

    const replies = await Promise.all(REQUESTS.map((request) => ask(request)));

    expect(replies).toEqual([
      '{"marked":{},"plain":{"0":"Bonjour"}}',
      '{"marked":{},"plain":{"0":"Bonjour"}}',
      '{"marked":{},"plain":{"0":"Bonjour"}}',
    ]);
  });

  it("rejects every call, whatever the request, with an Error carrying a saved error's message", async () => {
    const ask = replaying({ kind: "error", message: "socket hang up" });

    const rejections = await Promise.all(REQUESTS.map((request) => rejectionOf(ask(request))));

    expect(
      rejections.map((thrown) => ({
        isError: thrown instanceof Error,
        message: thrown instanceof Error ? thrown.message : thrown,
      }))
    ).toEqual([
      { isError: true, message: "socket hang up" },
      { isError: true, message: "socket hang up" },
      { isError: true, message: "socket hang up" },
    ]);
  });
});
