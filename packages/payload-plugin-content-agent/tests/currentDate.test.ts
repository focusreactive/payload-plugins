import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { runAgent } from "../src/agent/index.js";
import { todayOf } from "../src/agent/currentDate.js";
import * as mcpClient from "../src/agent/mcpClient.js";
import { openPayload, pluginOptions } from "./harness.js";

const schema: any = { collections: [], globals: [] };

const currentDateNote = (timeZone?: string, now?: Date) => todayOf(timeZone, now).note;

describe("the current date", () => {
  const lateEvening = new Date("2026-12-10T23:30:00Z");

  it("names the day in the time zone of the person", () => {
    expect(currentDateNote("America/New_York", lateEvening)).toContain("Thursday, 2026-12-10");
    expect(currentDateNote("Asia/Tokyo", lateEvening)).toContain("Friday, 2026-12-11");
  });

  it("falls back to the day of the server", () => {
    expect(currentDateNote(undefined, lateEvening)).toMatch(/Today is \w+, 2026-12-1[01] \(/u);
  });

  it.each(["", "Etc/Unknown"])("is the day in UTC when the server has no zone: %j", (timeZone) => {
    const format = Intl.DateTimeFormat;

    // Node gives "Etc/Unknown" for an empty TZ, and refuses the same name.
    vi.spyOn(Intl, "DateTimeFormat").mockImplementation(function zone(...args: any[]) {
      return args.length ? new format(...args) : { resolvedOptions: () => ({ timeZone }) };
    } as any);
    const note = currentDateNote(undefined, lateEvening);

    vi.restoreAllMocks();
    expect(note).toContain("Thursday, 2026-12-10 (time zone UTC)");
  });

  it.each([
    ["Asia/Tokyo", "2026-12-11T00:00:00+09:00", "2026-12-12T00:00:00+09:00"],
    ["America/New_York", "2026-12-10T00:00:00-05:00", "2026-12-11T00:00:00-05:00"],
    ["UTC", "2026-12-10T00:00:00+00:00", "2026-12-11T00:00:00+00:00"],
  ])("gives the start and the end of the day in %s", (timeZone, start, end) => {
    expect(currentDateNote(timeZone, lateEvening)).toContain(
      `today is from ${start} to before ${end}.`
    );
  });

  it("takes the offset of each end on a day when the clocks change", () => {
    for (const hour of ["00:30", "12:00", "22:30"])
      expect(currentDateNote("Europe/Berlin", new Date(`2026-03-29T${hour}:00+01:00`))).toContain(
        "from 2026-03-29T00:00:00+01:00 to before 2026-03-30T00:00:00+02:00."
      );
  });

  it("takes the offset of the start itself where the clocks change before noon in UTC", () => {
    expect(currentDateNote("Pacific/Auckland", new Date("2026-09-27T12:00:00+13:00"))).toContain(
      "from 2026-09-27T00:00:00+12:00 to before 2026-09-28T00:00:00+13:00."
    );
  });

  it("asks for the plain day in a field, not for the start of the day with the offset", () => {
    expect(currentDateNote("Asia/Tokyo", lateEvening)).toContain(
      "to write a day into a field, give the plain day, such as 2026-12-11."
    );
  });

  it("counts from today only in the last message of the person", () => {
    const note = currentDateNote("UTC", lateEvening);

    expect(note).toContain("relative date in the last message of the person");
    expect(note).toContain("Earlier messages can be from earlier days.");
  });

  it("stays the same for a whole day", () => {
    expect(currentDateNote("UTC", new Date("2026-12-10T00:00:00Z"))).toBe(
      currentDateNote("UTC", lateEvening)
    );
  });
});

// Two days at one moment, so the zone of the server cannot be right for both.
const zones = [
  { timeZone: "America/New_York", date: "2026-12-10" },
  { timeZone: "Asia/Tokyo", date: "2026-12-11" },
];

describe("the model of a chat turn", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (const method of ["log", "warn", "error"] as const)
      vi.spyOn(console, method).mockImplementation(() => undefined);
    vi.spyOn(mcpClient, "getMcpTools").mockResolvedValue({});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const finish = (unified: "stop" | "tool-calls") => ({
    type: "finish",
    finishReason: { unified, raw: unified },
    usage: {
      inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
      outputTokens: { total: 1, text: 1, reasoning: 0 },
    },
  });
  const answer = [
    { type: "text-start", id: "t" },
    { type: "text-delta", id: "t", delta: "ok" },
    { type: "text-end", id: "t" },
    finish("stop"),
  ];

  /** A model that gives these answers, one per request. */
  const chatModel = (...answers: unknown[][]) => {
    let request = 0;

    return new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [{ type: "stream-start", warnings: [] }, ...answers[request++]] as any,
        }),
      }),
    });
  };

  /** What the editor and the reviewer read when the person asks for an edit of one page. */
  async function editPrompts(
    timeZone: string,
    { onCall }: { onCall?: () => void } = {}
  ): Promise<string[]> {
    const pages: any = {
      globals: [],
      collections: [
        {
          slug: "pages",
          fields: [{ name: "title", type: "text" }],
          hasVersions: true,
          hasDrafts: true,
          hasAuth: false,
          timestamps: true,
        },
      ],
    };
    const input = JSON.stringify({
      collection: "pages",
      id: "1",
      instruction: "Add the date.",
    });
    const model = chatModel(
      [
        { type: "tool-call", toolCallId: "c", toolName: "editContent", input },
        finish("tool-calls"),
      ],
      answer
    );
    const edits: [string, object][] = [
      ["setValues", { edits: [{ ref: "title", value: "New" }] }],
      ["finishEdit", { summary: "done" }],
    ];
    const subagentModel = new MockLanguageModelV4({
      doGenerate: async () => {
        onCall?.();
        const [toolName, args] = edits.shift() ?? [];

        return {
          content: toolName
            ? [
                {
                  type: "tool-call",
                  toolCallId: toolName,
                  toolName,
                  input: JSON.stringify(args),
                },
              ]
            : [{ type: "text", text: "{}" }],
          warnings: [],
          ...finish(toolName ? "tool-calls" : "stop"),
        } as any;
      },
    });
    let page: Record<string, unknown> = { id: "1", title: "Old" };
    const payload = {
      ...openPayload(pages),
      findByID: async () => page,
      update: async ({ data }: any) => (page = { ...page, ...data }),
    };
    const response = await runAgent({
      messages: [
        {
          id: "m",
          role: "user",
          parts: [{ type: "text", text: "Put the date of today in it." }],
        },
      ],
      payload: payload as any,
      user: { id: 1, collection: "users" } as any,
      schema: pages,
      options: pluginOptions({ model, subagentModel }),
      memory: null,
      timeZone,
    });

    await response.text();

    return subagentModel.doGenerateCalls.map(({ prompt }) => JSON.stringify(prompt));
  }

  /** The system messages that the provider gets for one request. */
  async function systemTextAt(now: string, timeZone?: string): Promise<string[]> {
    vi.setSystemTime(new Date(now));
    const model = chatModel(answer);
    const response = await runAgent({
      messages: [
        {
          id: "m",
          role: "user",
          parts: [{ type: "text", text: "Which keywords rank now?" }],
        },
      ],
      payload: openPayload(schema) as any,
      user: { id: 1, collection: "users" } as any,
      schema,
      options: pluginOptions({ model }),
      memory: null,
      timeZone,
    });

    await response.text();

    return model.doStreamCalls[0].prompt
      .filter((message) => message.role === "system")
      .map((message) => String(message.content));
  }

  it("gets the date of the request, also when the server runs for days", async () => {
    const first = await systemTextAt("2026-12-10T12:00:00Z", "UTC");
    const later = await systemTextAt("2026-12-23T12:00:00Z", "UTC");

    expect(first.join("\n")).toContain("Today is Thursday, 2026-12-10");
    expect(later.join("\n")).toContain("Today is Wednesday, 2026-12-23");
    expect(later.join("\n")).not.toContain("2026-12-10");
  });

  it.each(zones)("gets the day of the person in $timeZone", async ({ timeZone, date }) => {
    const texts = await systemTextAt("2026-12-10T23:30:00Z", timeZone);

    expect(texts.join("\n")).toContain(date);
  });

  it("gets the date outside the cached part of the prompt", async () => {
    const [cached, perTurn] = await systemTextAt("2026-12-10T12:00:00Z", "UTC");

    expect(cached).not.toContain("2026-12-10");
    expect(perTurn).toContain("2026-12-10");
  });

  it.each(zones)("passes the day in $timeZone on to the editor", async ({ timeZone, date }) => {
    vi.setSystemTime(new Date("2026-12-10T23:30:00Z"));
    const [editor] = await editPrompts(timeZone);

    expect(editor).toMatch(new RegExp(`Today is \\w+, ${date} `, "u"));
  });

  it("keeps one day for the editor and the reviewer when the request runs over midnight", async () => {
    vi.setSystemTime(new Date("2026-12-10T23:59:00Z"));
    const prompts = await editPrompts("UTC", {
      onCall: () => vi.setSystemTime(new Date(Date.now() + 60 * 60_000)),
    });
    const review = prompts.find((prompt) => prompt.includes("What changed in the document"));

    expect(review).toContain("Today is Thursday, 2026-12-10");
    expect(prompts.join("\n")).not.toContain("2026-12-11");
  });
});
