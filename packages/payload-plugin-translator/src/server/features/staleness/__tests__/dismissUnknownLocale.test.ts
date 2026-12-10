import { describe, it, expect, vi } from "vitest";
import type { Payload, PayloadRequest } from "payload";

import { DismissStalenessHandler } from "../dismissStaleness.handler.js";
import type { StalenessConfig } from "../model.js";

describe("DismissStalenessHandler with a target_lng outside the configured locales", () => {
  it("answers 400 and never dismisses", async () => {
    const dismiss = vi.fn();
    const config = {
      managed: { collections: new Set(["posts"]), globals: new Set<string>() },
      stalenessFactory: () => ({ dismiss }),
    } as unknown as StalenessConfig;
    const req = {
      payload: {
        config: { localization: { defaultLocale: "en", locales: ["en", "de"] } },
      } as unknown as Payload,
      user: { id: "anna", collection: "users" },
      json: async () => ({ collection_slug: "posts", collection_id: "1", target_lng: "xx" }),
    } as unknown as PayloadRequest;

    const res = await new DismissStalenessHandler(config).handle(req);

    expect(res.status).toBe(400);
    expect(dismiss).not.toHaveBeenCalled();
  });
});
