import type { Payload } from "payload";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LOG_MAX_LINES } from "../../src/lib/constants";
import { netlifyClient } from "../../src/lib/netlify";
import { FakeLogSocket } from "../support/netlify";

const logger = { error: vi.fn() } as unknown as Payload["logger"];
const read = () => netlifyClient("token", logger).log("site", "deploy");

beforeEach(() => {
  vi.stubGlobal("WebSocket", FakeLogSocket);
});

afterEach(() => {
  FakeLogSocket.messages = null;
  vi.unstubAllGlobals();
});

describe("reading a build log", () => {
  it.each(["not a date", { nested: true }, 1e20])(
    "keeps a line whose timestamp is %j",
    async (ts) => {
      FakeLogSocket.messages = [{ log: "Building site", ts }];

      const { lines } = await read();

      expect(lines).toHaveLength(1);
      expect(Number.isNaN(Date.parse(lines[0]?.at ?? ""))).toBe(false);
    }
  );

  it("keeps only the latest lines", async () => {
    FakeLogSocket.messages = Array.from({ length: LOG_MAX_LINES * 3 }, (_, index) => ({
      log: `line ${index}`,
    }));

    const { lines } = await read();

    expect(lines).toHaveLength(LOG_MAX_LINES);
    expect(lines.at(-1)?.text).toBe(`line ${LOG_MAX_LINES * 3 - 1}`);
  });
});
