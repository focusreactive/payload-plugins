import { describe, expect, it, vi } from "vitest";

import { applyVariantPercentage } from "../../src/utils/applyVariantPercentage";
import type { VariantPercentageEntry } from "../../src/utils/buildPercentagePlan";

const makeSystem = () => {
  const update = vi.fn().mockResolvedValue({});
  const updatePublishedWithoutDraft = vi.fn().mockResolvedValue(true);
  return {
    system: { update, updatePublishedWithoutDraft } as never,
    update,
    updatePublishedWithoutDraft,
  };
};

const entry = (over: Partial<VariantPercentageEntry> = {}): VariantPercentageEntry => ({
  variantId: "v1",
  desired: 30,
  draftPercentage: 10,
  publishedPercentage: 10,
  isDirty: false,
  ...over,
});

const apply = (system: never, over: Partial<VariantPercentageEntry>, isPublish = true) =>
  applyVariantPercentage({
    collectionSlug: "pages",
    entry: entry(over),
    isPublish,
    system,
    context: {},
  });

describe("applyVariantPercentage", () => {
  it("writes only the draft when the original is saved as a draft", async () => {
    const { system, update, updatePublishedWithoutDraft } = makeSystem();
    await apply(system, {}, false);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0]?.[0]).toMatchObject({ draft: true, id: "v1" });
    expect(updatePublishedWithoutDraft).not.toHaveBeenCalled();
  });

  it("publishes cleanly with a single update when the variant has no unpublished changes", async () => {
    const { system, update, updatePublishedWithoutDraft } = makeSystem();
    await apply(system, {});
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0]?.[0]).not.toHaveProperty("draft");
    expect(updatePublishedWithoutDraft).not.toHaveBeenCalled();
  });

  it("writes the draft and the published value without publishing a dirty variant's draft", async () => {
    const { system, update, updatePublishedWithoutDraft } = makeSystem();
    await apply(system, { isDirty: true });
    expect(update.mock.calls[0]?.[0]).toMatchObject({ draft: true });
    expect(updatePublishedWithoutDraft).toHaveBeenCalledWith({
      collection: "pages",
      id: "v1",
      data: { _abPassPercentage: 30 },
    });
  });

  it("never touches the published value of a variant that was never published", async () => {
    const { system, update, updatePublishedWithoutDraft } = makeSystem();
    await apply(system, { isDirty: true, publishedPercentage: null });
    expect(update).toHaveBeenCalledTimes(1);
    expect(updatePublishedWithoutDraft).not.toHaveBeenCalled();
  });

  it("skips the published write when the published value already matches", async () => {
    const { system, update, updatePublishedWithoutDraft } = makeSystem();
    await apply(system, { isDirty: true, publishedPercentage: 30 });
    expect(update).toHaveBeenCalledTimes(1);
    expect(updatePublishedWithoutDraft).not.toHaveBeenCalled();
  });

  it("skips the draft write when the draft value already matches", async () => {
    const { system, update, updatePublishedWithoutDraft } = makeSystem();
    await apply(system, { isDirty: true, draftPercentage: 30 });
    expect(update).not.toHaveBeenCalled();
    expect(updatePublishedWithoutDraft).toHaveBeenCalledTimes(1);
  });
});
