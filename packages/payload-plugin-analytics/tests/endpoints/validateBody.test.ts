import { describe, expect, it } from "vitest";
import type { z } from "zod";
import {
  AnalyticsQuerySchema,
  TopNQuerySchema,
  SessionsListQuerySchema,
  TopCountriesQuerySchema,
  JourneysQuerySchema,
  MAX_JOURNEY_SAMPLE_LIMIT,
} from "../../src/endpoints/validateBody";
import type {
  AnalyticsQuery,
  TopNQuery,
  SessionsListQuery,
  TopCountriesQuery,
} from "../../src/types/query";

describe("AnalyticsQuerySchema", () => {
  it("accepts preset dateRange", () => {
    expect(AnalyticsQuerySchema.safeParse({ dateRange: { preset: "last-7d" } }).success).toBe(true);
  });
  it("accepts preset 'last-14d' (default)", () => {
    expect(AnalyticsQuerySchema.safeParse({ dateRange: { preset: "last-14d" } }).success).toBe(
      true
    );
  });
  it("accepts custom dateRange", () => {
    expect(
      AnalyticsQuerySchema.safeParse({ dateRange: { from: "2026-01-01", to: "2026-01-31" } })
        .success
    ).toBe(true);
  });
  it("rejects missing dateRange", () => {
    expect(AnalyticsQuerySchema.safeParse({}).success).toBe(false);
  });
  it("rejects from > to", () => {
    const r = AnalyticsQuerySchema.safeParse({
      dateRange: { from: "2026-02-01", to: "2026-01-01" },
    });
    expect(r.success).toBe(false);
    if (!r.success)
      expect(r.error.issues.some((i) => /from must be on or before to/iu.test(i.message))).toBe(
        true
      );
  });
  it("rejects non-ISO date strings", () => {
    expect(
      AnalyticsQuerySchema.safeParse({ dateRange: { from: "01/01/2026", to: "01/31/2026" } })
        .success
    ).toBe(false);
  });
  it("accepts comparison kind 'previous-period'", () => {
    expect(
      AnalyticsQuerySchema.safeParse({
        dateRange: { preset: "last-7d" },
        comparison: { kind: "previous-period" },
      }).success
    ).toBe(true);
  });
  it("rejects unknown comparison kind", () => {
    expect(
      AnalyticsQuerySchema.safeParse({
        dateRange: { preset: "last-7d" },
        comparison: { kind: "year-over-year" },
      }).success
    ).toBe(false);
  });
});

describe("TopNQuerySchema", () => {
  it("defaults limit to 10 when omitted", () => {
    const r = TopNQuerySchema.parse({ dateRange: { preset: "last-7d" } });
    expect(r.limit).toBe(10);
  });
  it("clamps limit > 100", () => {
    expect(
      TopNQuerySchema.safeParse({ dateRange: { preset: "last-7d" }, limit: 101 }).success
    ).toBe(false);
  });
  it("rejects limit < 1", () => {
    expect(TopNQuerySchema.safeParse({ dateRange: { preset: "last-7d" }, limit: 0 }).success).toBe(
      false
    );
  });
});

describe("TopCountriesQuerySchema", () => {
  it("defaults dimension to 'country' when omitted", () => {
    const r = TopCountriesQuerySchema.parse({ dateRange: { preset: "last-7d" } });
    expect(r.dimension).toBe("country");
  });
  it("accepts dimension 'country'", () => {
    const r = TopCountriesQuerySchema.safeParse({
      dateRange: { preset: "last-7d" },
      dimension: "country",
    });
    expect(r.success).toBe(true);
  });
  it("accepts dimension 'city'", () => {
    const r = TopCountriesQuerySchema.safeParse({
      dateRange: { preset: "last-7d" },
      dimension: "city",
    });
    expect(r.success).toBe(true);
  });
  it("rejects an unknown dimension", () => {
    const r = TopCountriesQuerySchema.safeParse({
      dateRange: { preset: "last-7d" },
      dimension: "region",
    });
    expect(r.success).toBe(false);
  });
  it("still defaults limit to 10", () => {
    const r = TopCountriesQuerySchema.parse({ dateRange: { preset: "last-7d" } });
    expect(r.limit).toBe(10);
  });
});

describe("SessionsListQuerySchema", () => {
  it("defaults limit to 50, accepts hadLeadAction", () => {
    const r = SessionsListQuerySchema.parse({
      dateRange: { preset: "last-7d" },
      hadLeadAction: true,
    });
    expect(r.limit).toBe(50);
  });
  it("rejects cursor that is not a string", () => {
    expect(
      SessionsListQuerySchema.safeParse({ dateRange: { preset: "last-7d" }, cursor: 123 }).success
    ).toBe(false);
  });
  it("rejects limit > 250", () => {
    expect(
      SessionsListQuerySchema.safeParse({ dateRange: { preset: "last-7d" }, limit: 251 }).success
    ).toBe(false);
  });

  it("accepts source/device/country fields", () => {
    const r = SessionsListQuerySchema.safeParse({
      dateRange: { preset: "last-7d" },
      source: "google",
      device: "mobile",
      country: "US",
    });
    expect(r.success).toBe(true);
  });

  it("rejects an unknown device category", () => {
    const r = SessionsListQuerySchema.safeParse({
      dateRange: { preset: "last-7d" },
      device: "smart-fridge",
    });
    expect(r.success).toBe(false);
  });

  it("rejects an empty source string", () => {
    const r = SessionsListQuerySchema.safeParse({
      dateRange: { preset: "last-7d" },
      source: "",
    });
    expect(r.success).toBe(false);
  });
});

// Compile-time: these `_X` are unused at runtime but force tsc to verify the equivalence.
type _ChkAnalytics = z.infer<typeof AnalyticsQuerySchema> extends AnalyticsQuery ? true : false;
type _ChkTopN = z.infer<typeof TopNQuerySchema> extends TopNQuery ? true : false;
type _ChkSessionList =
  z.infer<typeof SessionsListQuerySchema> extends SessionsListQuery ? true : false;
type _ChkTopCountries =
  z.infer<typeof TopCountriesQuerySchema> extends TopCountriesQuery ? true : false;

// Force usage so tsc doesn't elide them:
const _x1: _ChkAnalytics = true;
const _x2: _ChkTopN = true;
const _x3: _ChkSessionList = true;
const _x4: _ChkTopCountries = true;
void _x1;
void _x2;
void _x3;
void _x4;

describe("JourneysQuerySchema", () => {
  const query = (sampleLimit: number) =>
    JourneysQuerySchema.safeParse({ dateRange: { preset: "last-7d" }, sampleLimit });

  it("accepts a sampleLimit up to the cap and rejects one above it", () => {
    expect(query(MAX_JOURNEY_SAMPLE_LIMIT).success).toBe(true);
    expect(query(MAX_JOURNEY_SAMPLE_LIMIT + 1).success).toBe(false);
  });
});
