import { describe, expect, it } from "vitest";

import { DismissGlobalStalenessInputSchema } from "../../staleness/model.js";
import { EnqueueGlobalInputSchema } from "../model.js";

describe("the body of an enqueue on a global", () => {
  it("takes what a collection takes, without the collection's address", () => {
    expect(EnqueueGlobalInputSchema.safeParse({ target_lng: "de" }).success).toBe(true);
    expect(EnqueueGlobalInputSchema.safeParse({ target_lng: ["de", "fr"] }).success).toBe(true);
  });

  it("refuses a body that names a collection, a document id or a list of them", () => {
    const named = (extra: Record<string, unknown>) =>
      EnqueueGlobalInputSchema.safeParse({ target_lng: "de", ...extra }).success;

    expect(named({ collection_slug: "posts" })).toBe(false);
    expect(named({ collection_id: ["1"] })).toBe(false);
    expect(named({ global_slug: "header" })).toBe(false);
  });

  it("refuses a body with no target", () => {
    expect(EnqueueGlobalInputSchema.safeParse({}).success).toBe(false);
  });
});

describe("the body of a dismiss on a global", () => {
  it("takes only a target", () => {
    expect(DismissGlobalStalenessInputSchema.safeParse({ target_lng: "de" }).success).toBe(true);
    expect(
      DismissGlobalStalenessInputSchema.safeParse({ target_lng: "de", collection_id: "1" }).success
    ).toBe(false);
    expect(DismissGlobalStalenessInputSchema.safeParse({}).success).toBe(false);
  });
});
