import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { GlobalConfig } from "payload";
import {
  createPayloadJobsRunner,
  withAutoTranslate,
} from "@focus-reactive/payload-plugin-translator";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";

const header: GlobalConfig = {
  slug: "auto-header",
  fields: [{ name: "title", type: "text", localized: true }],
};

let booted: TestPayload;

beforeAll(async () => {
  booted = await bootTestPayload({
    globals: [withAutoTranslate(header, { targets: ["de", "fr"] })],
    runner: createPayloadJobsRunner({ autoRun: false }),
  });
});

afterAll(async () => {
  await booted.cleanup();
});

const runsOf = async () => {
  const found = await booted.payload.find({
    collection: "translator-runs",
    where: { collectionSlug: { equals: "global:auto-header" } },
    pagination: false,
  });
  return found.docs as unknown as { targetLng: string; settledAt: string | null }[];
};

describe("auto-translate on a global, with a queue that has not run yet", () => {
  it("gives one set of runs for a second save while the first is still live", async () => {
    for (const title of ["First", "Second"]) {
      await booted.payload.updateGlobal({
        slug: "auto-header" as never,
        locale: "en",
        data: { title } as never,
      });
    }

    const runs = await runsOf();
    expect(runs.map((run) => run.targetLng).sort()).toEqual(["de", "fr"]);
    expect(runs.every((run) => run.settledAt === null)).toBe(true);
  });
});
