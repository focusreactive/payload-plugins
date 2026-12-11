import { describe, it, expect } from "vitest";

import { channelOf } from "../channelOf.js";

describe("which channel the caller arrived on", () => {
  it("names each strategy Payload and its MCP plugin set", () => {
    expect(channelOf("local-jwt")).toBe("session");
    expect(channelOf("api-key")).toBe("api-key");
    expect(channelOf("mcp-api-key")).toBe("mcp");
  });

  it("refuses to read a strategy it does not know as a panel session", () => {
    expect(
      channelOf("some-host-sso"),
      "a host writes `channel === 'session'` to narrow a grant; an unknown strategy passing that test would widen it"
    ).toBe("other");
  });

  it("reports an absent strategy as one it does not know", () => {
    expect(channelOf(undefined)).toBe("other");
    expect(channelOf("")).toBe("other");
  });

  it("answers with a channel even for a strategy named after an Object member", () => {
    expect(
      channelOf("constructor"),
      "a plain-object lookup would hand back a function from the prototype"
    ).toBe("other");
    expect(channelOf("toString")).toBe("other");
  });
});
