import type { Payload } from "payload";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { hasMarker } from "../../src/shared/stegaText";

import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";

describe("a draft read through Payload with the default enrichment", () => {
  let payload: Payload;
  let pageId: number | string;

  const titleOf = async (context?: Record<string, unknown>) => {
    const read = await payload.findByID({
      collection: "pages",
      ...(context && { context }),
      draft: true,
      id: pageId,
      locale: "en",
    });
    return read.title as string;
  };

  beforeAll(async () => {
    payload = await startRealPayload({
      name: "enrichment-default",
      plugin: { enrichment: undefined },
    });
    ({ id: pageId } = await payload.create({
      collection: "pages",
      data: { title: "Draft" },
      draft: true,
      locale: "en",
    }));
  }, START_TIMEOUT_MS);

  afterAll(() => payload.destroy());

  it("leaves a read that does not ask for visual editing without markers", async () => {
    expect(hasMarker(await titleOf())).toBe(false);
  });

  it("marks a read that asks for visual editing", async () => {
    expect(hasMarker(await titleOf({ visualEditing: true }))).toBe(true);
  });
});
