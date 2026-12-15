// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TranslationRepositoryProvider } from "../api/TranslationRepositoryContext.js";
import { POLL_INTERVAL_MS } from "../queries/polling.js";
import { useCollectionRuns } from "../queries/useCollectionRuns.js";
import { InMemoryTranslationRepository } from "./InMemoryTranslationRepository.fixture.js";

const LOCALES = { source: "en", targets: ["de", "fr"] };

function setUp() {
  const repository = new InMemoryTranslationRepository(
    [
      { kind: "collection", collection: "pages", id: "1" },
      { kind: "collection", collection: "pages", id: "2" },
    ],
    LOCALES
  );
  const read = vi.spyOn(repository, "getCollectionStatus");
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={new QueryClient()}>
      <TranslationRepositoryProvider repository={repository}>
        {children}
      </TranslationRepositoryProvider>
    </QueryClientProvider>
  );
  return { repository, read, wrapper };
}

const enqueue = (repository: InMemoryTranslationRepository, id: string) =>
  repository.enqueueDocument({
    target_lng: "de",
    collection_slug: "pages",
    collection_id: [id],
  });

describe("useCollectionRuns", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("serves two components with one read and the same counts", async () => {
    const { repository, read, wrapper } = setUp();
    await enqueue(repository, "1");
    read.mockClear();

    const { result } = renderHook(() => [useCollectionRuns("pages"), useCollectionRuns("pages")], {
      wrapper,
    });
    await waitFor(() => expect(result.current[0]?.data).toBeDefined());

    expect(read).toHaveBeenCalledTimes(1);
    expect(result.current[0]?.data).toMatchObject({ queued: 1, translating: 0, failed: 0 });
    expect(result.current[1]?.data).toStrictEqual(result.current[0]?.data);
  });

  it("polls every interval while a document is live and stops when none is", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { repository, read, wrapper } = setUp();
    await enqueue(repository, "1");
    read.mockClear();
    const { result } = renderHook(() => useCollectionRuns("pages"), { wrapper });
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));

    await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS));
    expect(read).toHaveBeenCalledTimes(2);

    await repository.cancel({ collection: "pages", ids: ["1"] });
    await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS));
    expect(read).toHaveBeenCalledTimes(3);
    expect(result.current.data?.liveIds.size).toBe(0);

    await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 3));
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("does not poll for a failed count alone", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { repository, read, wrapper } = setUp();
    await enqueue(repository, "1");
    repository.world.settle({ collection: "pages", id: "1" }, "failed");
    read.mockClear();
    const { result } = renderHook(() => useCollectionRuns("pages"), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());

    await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 3));

    expect(result.current.data).toMatchObject({ failed: 1, queued: 0, translating: 0 });
    expect(read).toHaveBeenCalledTimes(1);
  });
});
