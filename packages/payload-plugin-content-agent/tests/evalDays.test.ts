import { describe, expect, it } from "vitest";
// @ts-expect-error plain JavaScript module without type declarations
import { dayIn, isDay, zoneWithAnotherDay } from "../evals/lib/days.mjs";

const HOURS = Array.from({ length: 24 }, (_none, hour) => new Date(Date.UTC(2026, 11, 28, hour)));

describe("the days of an eval", () => {
  it("has a zone with another day than UTC at every hour", () => {
    for (const now of HOURS) {
      const { timeZone, day } = zoneWithAnotherDay(now);

      expect(day).toBe(dayIn(timeZone, now));
      expect(day).not.toBe("2026-12-28");
    }
  });

  it("takes the day of the person and refuses the day of the server", () => {
    for (const now of HOURS) {
      const { timeZone, day } = zoneWithAnotherDay(now);

      expect(isDay(`${day}T00:00:00.000Z`, day)).toBe(true);
      expect(isDay(`${day}T12:00:00.000Z`, day)).toBe(true);
      expect(isDay("2026-12-28T00:00:00.000Z", day)).toBe(false);
      expect(isDay("2026-12-28T12:00:00.000Z", day)).toBe(false);
    }

    // The start of 2026-12-29 in Kiritimati: a site that shows days in UTC shows the day before.
    expect(isDay("2026-12-28T10:00:00.000Z", "2026-12-29")).toBe(false);
    expect(isDay(null, "2026-12-29")).toBe(false);
  });
});
