import { expect, it, vi } from "vitest";
import { createChatHandler } from "../src/api/chatEndpoint.js";
import { runAgent } from "../src/agent/index.js";
import type { ResolvedPluginOptions } from "../src/types.js";

vi.mock("../src/agent/index.js", () => ({
  runAgent: vi.fn(async () => new Response("ok", { status: 200 })),
}));

it.each([
  ["Asia/Tokyo", "Asia/Tokyo"],
  ["Mars/Olympus", undefined],
  [undefined, undefined],
])("the time zone %s of the browser reaches the agent as %s", async (sent, timeZone) => {
  const handler = createChatHandler({ globals: [], collections: [] }, {
    schemaPromptMode: "auto",
  } as ResolvedPluginOptions);
  const messages = [{ id: "m", role: "user", parts: [{ type: "text", text: "Which day is it?" }] }];

  vi.mocked(runAgent).mockClear();
  await handler({
    user: { id: `zone-${sent}`, collection: "users" },
    json: async () => ({ messages, timeZone: sent }),
  } as any);

  expect(vi.mocked(runAgent).mock.calls[0][0].timeZone).toBe(timeZone);
});
