import { describe, expect, it } from "vitest";
import type { ResolvedAbConfig } from "../../../src/config/resolveAbConfig";
import type { AbExperimentRecord } from "../../../src/services/queries/getAbExperimentRecords";
import { getExperimentBucketMeta } from "../../../src/services/queries/getExperimentBucketMeta";
import { fakeLookup } from "../../__helpers__/lookup";

const ab: ResolvedAbConfig = {
  experimentsCollectionSlug: "ab-experiments",
  dimensions: {
    experiment: "fr_ab_experiment",
    variant: "fr_ab_variant",
    visitorId: "fr_ab_visitor_id",
  },
  stats: { alpha: 0.05, power: 0.8, srmThreshold: 0.001, srmWindowDays: 7 },
  winRate: { mdeCeiling: 0.2, sessionFloor: 100 },
  variantFields: {
    variantOf: "_abVariantOf",
    passPercentage: "_abPassPercentage",
    slug: "slug",
    name: "title",
  },
};

const record = (over: Partial<AbExperimentRecord> = {}): AbExperimentRecord => ({
  manifestKey: "/en/about",
  parentDocId: "p1",
  parentCollection: "pages",
  locale: "en",
  startedAt: "2026-05-01",
  ...over,
});

const lookupWith = (variants: Array<Record<string, unknown>>) =>
  fakeLookup(
    {
      pages: {
        fields: ["slug", "_abVariantOf"],
        docs: variants.map((v, i) => ({ id: i + 1, ...v })),
      },
      users: { fields: ["email"], docs: [{ id: 1, email: "a@b.c" }] },
    },
    { locales: ["en", "de"] }
  );

describe("getExperimentBucketMeta", () => {
  it("maps variant slug->configured share + name and computes control share as the remainder", async () => {
    const lookup = lookupWith([
      { slug: "about--a", _abPassPercentage: 25, title: "Story-led" },
      { slug: "about--b", _abPassPercentage: 25, title: "Social proof" },
    ]);
    const meta = await getExperimentBucketMeta(record(), ab, lookup);
    expect(meta["about--a"]).toEqual({ configuredShare: 0.25, name: "Story-led" });
    expect(meta["about--b"]).toEqual({ configuredShare: 0.25, name: "Social proof" });
    expect(meta["original"]).toEqual({ configuredShare: 0.5, name: null });
    expect(lookup.caller.find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "pages",
        where: { _abVariantOf: { equals: "p1" } },
        locale: "en",
      })
    );
  });

  it("falls back to slug as name when the name field is empty", async () => {
    const meta = await getExperimentBucketMeta(
      record({ locale: null }),
      ab,
      lookupWith([{ slug: "about--a", _abPassPercentage: 50, title: "" }])
    );
    expect(meta["about--a"]).toEqual({ configuredShare: 0.5, name: "about--a" });
    expect(meta["original"]?.configuredShare).toBe(0.5);
  });

  it("does not follow a record to a collection without the variant field", async () => {
    const lookup = lookupWith([]);
    const meta = await getExperimentBucketMeta(record({ parentCollection: "users" }), ab, lookup);
    expect(lookup.caller.find).not.toHaveBeenCalled();
    expect(Object.keys(meta)).toEqual(["original"]);
  });

  it("does not follow a record to a collection the config does not have", async () => {
    const lookup = lookupWith([]);
    await getExperimentBucketMeta(record({ parentCollection: "secrets" }), ab, lookup);
    expect(lookup.caller.find).not.toHaveBeenCalled();
  });

  it("drops a locale the config does not have", async () => {
    const lookup = lookupWith([]);
    await getExperimentBucketMeta(record({ locale: "xx" }), ab, lookup);
    expect(lookup.caller.find).toHaveBeenCalledWith(expect.objectContaining({ locale: undefined }));
  });
});
