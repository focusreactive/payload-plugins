// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DocumentTranslationStatus } from "../../../entities/translation/model/enums.js";
import type { CollectionTranslationPanel } from "../../../entities/translation/model/types.js";
import { NextApiError } from "../../../shared/lib/errors/handleApiError.js";

import { CollectionTranslationProgress } from "./CollectionTranslationProgress.js";

const { cancel, toast } = vi.hoisted(() => ({
  cancel: vi.fn(),
  toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() },
}));

// `@payloadcms/ui` ships CSS imports Vitest's resolver cannot load, so the leaves used here are stubbed.
vi.mock("@payloadcms/ui", () => ({ ShimmerEffect: () => null, toast }));
vi.mock("@payloadcms/ui/icons/Trash", () => ({ TrashIcon: () => null }));

vi.mock("../../../entities/translation/api/queries/useTranslatorCapabilities.js", () => ({
  useTranslatorCapabilities: () => ({
    translate: true,
    translateInBulk: true,
    publish: false,
    manageJobs: false,
  }),
}));

vi.mock("../../../entities/translation/api/mutations/useCancelCollectionTranslations.js", () => ({
  useCancelCollectionTranslations: () => ({ mutateAsync: cancel, isPending: false }),
}));

const panel = (
  over: Partial<Record<DocumentTranslationStatus, number>> = {}
): CollectionTranslationPanel => ({
  counts: {
    [DocumentTranslationStatus.PENDING]: 0,
    [DocumentTranslationStatus.RUNNING]: 0,
    [DocumentTranslationStatus.COMPLETED]: 0,
    [DocumentTranslationStatus.FAILED]: 0,
    ...over,
  },
  failedWindowMs: 259_200_000,
  cancellablePending: 0,
});

const panelWithWindow = (ms: number): CollectionTranslationPanel => ({
  ...panel({ [DocumentTranslationStatus.FAILED]: 1 }),
  failedWindowMs: ms,
});

const show = (data: CollectionTranslationPanel) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CollectionTranslationProgress collection="docs" data={data} isPending={false} />
    </QueryClientProvider>
  );

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const queued = (cancellablePending: number) => ({
  ...panel({ [DocumentTranslationStatus.PENDING]: 3 }),
  cancellablePending,
});

const cancelButton = () => screen.queryByRole("button", { name: "Cancel translations" });

describe("cancelling a collection's queued translations", () => {
  it("is not offered when the user may cancel none of them", () => {
    show(queued(0));

    expect(cancelButton()).toBeNull();
  });

  it("says how many it cancelled and that the others stay queued", async () => {
    cancel.mockResolvedValue(1);
    show(queued(1));

    fireEvent.click(cancelButton()!);

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Cancelled 1 queued translation. You can cancel only translations you queued."
      )
    );
  });

  it("shows a refusal as a sentence", async () => {
    cancel.mockRejectedValue(new NextApiError("Forbidden", undefined, 403));
    show(queued(1));

    fireEvent.click(cancelButton()!);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "You don't have permission to cancel translations in this collection."
      )
    );
  });
});

describe("the collection progress panel", () => {
  it("offers no row for work that finished", () => {
    show(panel({ [DocumentTranslationStatus.COMPLETED]: 7 }));

    expect(
      screen.queryByText(/translated/iu),
      "a collection-wide total is a statistic nobody acts on; the document's own status answers it"
    ).toBeNull();
  });

  it("still names the work in flight", () => {
    show(panel({ [DocumentTranslationStatus.RUNNING]: 2, [DocumentTranslationStatus.PENDING]: 5 }));

    expect(screen.queryByText(/translating/iu)).not.toBeNull();
    expect(screen.queryByText(/queued/iu)).not.toBeNull();
  });

  it("says how far back the failures it counts go", () => {
    show(panel({ [DocumentTranslationStatus.FAILED]: 4 }));

    expect(
      screen.queryByText(/3 days/iu),
      "without the window the number reads as every failure there has ever been"
    ).not.toBeNull();
  });

  it.each([
    [36 * 60 * 60 * 1000, /1 day 12 hours/iu, "two units, not flattened to the larger one"],
    [24 * 60 * 60 * 1000, /\b1 day\b/iu, "a lone unit is singular"],
    [90 * 60 * 1000, /1 hour 30 minutes/iu, "units smaller than a day are spelled too"],
    [30 * 1000, /under a minute/iu, "a span too short to name still reads as a span"],
  ])("spells a %i ms window in the units it divides into", (ms, phrase, why) => {
    show(panelWithWindow(ms));

    expect(screen.queryByText(phrase), why).not.toBeNull();
  });
});
