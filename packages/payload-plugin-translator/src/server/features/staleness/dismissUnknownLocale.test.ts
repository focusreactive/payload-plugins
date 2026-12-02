import { describe, it, expect, vi } from "vitest";
import type { Payload, PayloadRequest } from "payload";

import type { ProvenanceService } from "../../modules/provenance/index.js";

import { DismissStalenessHandler } from "./dismissStaleness.handler.js";
import type { StalenessConfig } from "./model.js";

describe("DismissStalenessHandler with a target_lng outside the configured locales", () => {
  it("answers 400 and never dismisses", async () => {
    const dismiss = vi.fn();
    const config: StalenessConfig = {
      availableCollections: new Set(["posts"]) as StalenessConfig["availableCollections"],
      provenanceServiceFactory: () => ({ dismiss }) as unknown as ProvenanceService,
    };
    const req = {
      payload: { config: { localization: { locales: ["en", "de"] } } } as unknown as Payload,
      json: async () => ({ collection_slug: "posts", collection_id: "1", target_lng: "xx" }),
    } as unknown as PayloadRequest;

    const res = await new DismissStalenessHandler(config).handle(req);

    expect(res.status).toBe(400);
    expect(dismiss).not.toHaveBeenCalled();
  });
});
