import { describe, expect, it } from "vitest";
import {
  getAbExperimentRecordByKey,
  getAbExperimentRecords,
  MAX_EXPERIMENTS,
} from "../../../src/services/queries/getAbExperimentRecords";
import { fakeLookup } from "../../__helpers__/lookup";

const rows = [
  {
    id: 1,
    manifestKey: "/en/about",
    parentDocId: "p1",
    parentCollection: "pages",
    locale: "en",
    startedAt: "2026-05-01",
  },
  {
    id: 2,
    manifestKey: "/en/pricing",
    parentDocId: "p2",
    parentCollection: "pages",
    locale: "en",
    startedAt: "2026-04-20",
  },
];

function lookup() {
  const fake = fakeLookup({ "ab-experiments": { docs: rows } });
  fake.caller.find.mockImplementation((async ({
    where,
  }: {
    where?: { manifestKey?: { equals?: string } };
  }) => {
    const key = where?.manifestKey?.equals;
    return { docs: key ? rows.filter((r) => r.manifestKey === key) : rows };
  }) as never);
  return fake;
}

describe("getAbExperimentRecords", () => {
  it("returns the experiments the caller reads, capped", async () => {
    const fake = lookup();
    const out = await getAbExperimentRecords("ab-experiments", fake);
    expect(out).toHaveLength(2);
    expect(out[0]?.manifestKey).toBe("/en/about");
    expect(fake.caller.find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "ab-experiments", limit: MAX_EXPERIMENTS })
    );
  });

  it("looks up a single row by manifestKey", async () => {
    const one = await getAbExperimentRecordByKey("ab-experiments", "/en/pricing", lookup());
    expect(one?.parentDocId).toBe("p2");
  });

  it("returns nothing when the config has no experiments collection", async () => {
    const fake = fakeLookup({});
    expect(await getAbExperimentRecords("ab-experiments", fake)).toEqual([]);
    expect(fake.caller.find).not.toHaveBeenCalled();
  });
});
