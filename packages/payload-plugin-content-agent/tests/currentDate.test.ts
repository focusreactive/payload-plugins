import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { runAgent } from "../src/agent/index.js";
import { currentDateNote } from "../src/agent/currentDate.js";
import * as mcpClient from "../src/agent/mcpClient.js";
import { openPayload, pluginOptions } from "./harness.js";

const schema: any = { collections: [], globals: [] };

describe("currentDateNote", () => {
  const lateEvening = new Date("2026-12-10T23:30:00Z");

  it("names the day in the time zone of the person", () => {
    expect(currentDateNote("America/New_York", lateEvening)).toContain("Thursday, 2026-12-10");
    expect(currentDateNote("Asia/Tokyo", lateEvening)).toContain("Friday, 2026-12-11");
  });

  it("falls back to the day of the server", () => {
    expect(currentDateNote(undefined, lateEvening)).toMatch(/Today is \w+, 2026-12-1[01] \(/u);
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

  /** The system messages that the provider gets for one request. */
  async function systemTextAt(now: string, timeZone?: string): Promise<string[]> {
    vi.setSystemTime(new Date(now));
    const model = chatModel(answer);
    const response = await runAgent({
      messages: [
        { id: "m", role: "user", parts: [{ type: "text", text: "Which keywords rank now?" }] },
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
    const input = JSON.stringify({ collection: "pages", id: "1", instruction: "Add the date." });
    const model = chatModel(
      [
        { type: "tool-call", toolCallId: "c", toolName: "editContent", input },
        finish("tool-calls"),
      ],
      answer
    );
    const subagentModel = new MockLanguageModelV4({
      doGenerate: async () =>
        ({ content: [{ type: "text", text: "ok" }], warnings: [], ...finish("stop") }) as any,
    });
    const payload = {
      ...openPayload(pages),
      findByID: async () => ({ id: "1", title: "Old" }),
    };
    const response = await runAgent({
      messages: [
        { id: "m", role: "user", parts: [{ type: "text", text: "Put the date of today in it." }] },
      ],
      payload: payload as any,
      user: { id: 1, collection: "users" } as any,
      schema: pages,
      options: pluginOptions({ model, subagentModel }),
      memory: null,
      timeZone,
    });

    await response.text();
    expect(JSON.stringify(subagentModel.doGenerateCalls[0]?.prompt)).toMatch(
      new RegExp(`Today is \\w+, ${date} `, "u")
    );
  });
});
