import { createPayloadJobsRunner } from "@focus-reactive/payload-plugin-translator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootTestPayload, type TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

describe("a runner that can put a failed run back", () => {
  let queued: TestPayload;

  beforeAll(async () => {
    queued = await bootTestPayload({ runner: createPayloadJobsRunner({ autoRun: false }) });
  });
  afterAll(async () => {
    await queued?.cleanup();
  });

  it("registers the document and the collection retry routes", () => {
    const registered = (queued.payload.config.endpoints ?? []).map((e) => e.path);

    expect(registered).toContain("/translator/retry/:collection_slug/:collection_id");
    expect(registered).toContain("/translator/retry/:collection_slug");
  });

  it("answers the retry count on the collection read", async () => {
    const res = await callEndpoint(
      queued.payload,
      "get",
      "/translator/collection/:collection_slug",
      {
        routeParams: { collection_slug: "docs" },
      }
    );

    expect((res.data as { data: { retry?: unknown } }).data.retry).toEqual({ documents: 0 });
  });
});
