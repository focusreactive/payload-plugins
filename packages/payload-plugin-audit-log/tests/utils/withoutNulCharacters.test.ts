import { describe, expect, it } from "vitest";
import { withoutNulCharacters } from "../../src/utils/withoutNulCharacters";

describe("withoutNulCharacters", () => {
  it("removes NUL characters from text", () => {
    expect(withoutNulCharacters("Pri\u0000cing\u0000")).toBe("Pricing");
  });

  it("removes them from text nested in objects and arrays, and from keys", () => {
    expect(
      withoutNulCharacters({
        target: { label: "Ho\u0000me", docId: "\u00001" },
        changes: ["ti\u0000tle", "items.2"],
        metadata: { "re\u0000ason": ["a\u0000"] },
      })
    ).toEqual({
      target: { label: "Home", docId: "1" },
      changes: ["title", "items.2"],
      metadata: { reason: ["a"] },
    });
  });

  it("keeps every other value as it is", () => {
    const occurredAt = new Date("2026-11-04T10:00:00.000Z");
    const event = { occurredAt, overrideAccess: false, count: 3, ip: null, label: "Home" };
    expect(withoutNulCharacters(event)).toEqual(event);
    expect(withoutNulCharacters(event).occurredAt).toBe(occurredAt);
  });

  it("keeps a value of a class as it is, so it is written the way the class says", () => {
    const address = new URL("https://example.com/a");
    const metadata = { address, label: "Ho\u0000me" };
    expect(withoutNulCharacters(metadata)).toEqual({ address, label: "Home" });
    expect(withoutNulCharacters(metadata).address).toBe(address);
  });
});
