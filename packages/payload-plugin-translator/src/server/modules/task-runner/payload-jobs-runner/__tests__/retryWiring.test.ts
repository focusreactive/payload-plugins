import { describe, expect, it, vi } from "vitest";
import type { Payload } from "payload";

import { createSyncRunner } from "../../sync-runner/index.js";
import { createPayloadJobsRunner } from "../PayloadJobsRunnerProvider.js";
import { aJob } from "./fixtures/aJob.js";
import { aJobsCollection } from "./fixtures/aJobsCollection.js";
import type { AuthorisedHandle } from "../../../../shared/access/authorised.js";

const context = { handler: vi.fn(), report: vi.fn() };

describe("the Payload jobs runner and its retry", () => {
  it("declares retry beside stop and run", () => {
    expect(createPayloadJobsRunner().capabilities).toEqual({ stop: true, run: true, retry: true });
  });

  it("implements it, and puts back through the jobs it owns", async () => {
    const fake = aJobsCollection({
      jobs: [
        aJob({
          workflowSlug: "translate_document_locales",
          input: { handle: "run-1", locales: ["de"] },
        }),
      ],
    });
    const payload = { find: fake.jobs.find, update: fake.jobs.update } as unknown as Payload;
    const runner = createPayloadJobsRunner().create(payload, context);

    expect(typeof runner.retry).toBe("function");
    expect(await runner.retry?.(["run-1" as AuthorisedHandle])).toEqual([{ success: true }]);
  });

  it("is left out of the sync runner, so it gets no route", () => {
    const provider = createSyncRunner();

    expect(provider.capabilities.retry).toBeUndefined();
  });
});
