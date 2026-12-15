// @vitest-environment jsdom
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { describe, expect, it, vi } from "vitest";

import { ApiRequestError } from "../../../shared/api/errors/ApiRequestError.js";
import { TranslationRepositoryProvider } from "../api/TranslationRepositoryContext.js";
import { useQueueDocumentTranslation } from "../mutations/useQueueDocumentTranslation.js";
import { useRetryCollectionTranslations } from "../mutations/useRetryCollectionTranslations.js";
import { useRunDocumentTranslation } from "../mutations/useRunDocumentTranslation.js";
import { translationKeys } from "../queries/translationKeys.js";
import { InMemoryTranslationRepository } from "./InMemoryTranslationRepository.fixture.js";

const LOCALES = { source: "en", targets: ["de", "fr"] };

function setup() {
  const repository = new InMemoryTranslationRepository(
    [{ kind: "collection", collection: "pages", id: "1" }],
    LOCALES
  );
  const read = vi.fn(() =>
    repository.getDocumentState({ kind: "collection", collection: "pages", id: "1" })
  );
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={new QueryClient()}>
      <TranslationRepositoryProvider repository={repository}>
        {children}
      </TranslationRepositoryProvider>
    </QueryClientProvider>
  );
  const { result } = renderHook(
    () => ({
      state: useQuery({ queryKey: translationKeys.document("pages", "1"), queryFn: read }),
      enqueue: useQueueDocumentTranslation(),
      runNow: useRunDocumentTranslation(),
    }),
    { wrapper }
  );
  return { result, read };
}

const enqueueDe = {
  target_lng: "de",
  collection_slug: "pages",
  collection_id: ["1"],
};

const rejectionOf = async (action: () => Promise<unknown>): Promise<unknown> => {
  try {
    await action();
  } catch (error) {
    return error;
  }
  return undefined;
};

describe("an action refreshes the translation reads when it settles", () => {
  it("after it succeeds", async () => {
    const { result, read } = setup();
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));

    await act(() => result.current.enqueue.mutateAsync(enqueueDe));

    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    expect(
      result.current.state.data?.locales.find(({ locale }) => locale === "de")?.run
    ).toBeTruthy();
  });

  it("after the server refuses it as busy, so the screen shows the run that made it busy", async () => {
    const { result, read } = setup();
    await act(() => result.current.enqueue.mutateAsync(enqueueDe));
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));

    const refusal = await act(() =>
      rejectionOf(() => result.current.enqueue.mutateAsync(enqueueDe))
    );

    expect(refusal).toBeInstanceOf(ApiRequestError);
    expect(refusal).toMatchObject({ reason: "busy" });
    await waitFor(() => expect(read).toHaveBeenCalledTimes(3));
  });

  it("after it fails for any other reason", async () => {
    const { result, read } = setup();
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));

    const failure = await act(() =>
      rejectionOf(() =>
        result.current.runNow.mutateAsync({
          document: { kind: "collection", collection: "pages", id: "no-run" },
        })
      )
    );

    expect(failure).toMatchObject({ reason: "not-found" });
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  });
});

describe("the single-document action takes one document", () => {
  it("refuses a second id before any request is made", async () => {
    const { result, read } = setup();
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));

    const refusal = await rejectionOf(() =>
      result.current.enqueue.mutateAsync({ ...enqueueDe, collection_id: ["1", "2"] })
    );

    expect(refusal).toBeInstanceOf(ApiRequestError);
    expect((refusal as ApiRequestError).message).toContain("one document");
  });
});

describe("a run action is pending until the document read has come back", () => {
  it("stays pending while the refetch it started is still out", async () => {
    const { result, read } = setup();
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
    let answerTheRead: (() => void) | undefined;
    const answer = await read();
    read.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => {
        answerTheRead = resolve;
      });
      return answer;
    });

    act(() => result.current.enqueue.mutate(enqueueDe));
    await waitFor(() => expect(read).toHaveBeenCalledTimes(3));

    expect(result.current.enqueue.isPending).toBe(true);
    act(() => answerTheRead?.());
    await waitFor(() => expect(result.current.enqueue.isPending).toBe(false));
  });
});

describe("a collection retry refreshes the collection status when it settles", () => {
  const retrySetup = () => {
    const repository = new InMemoryTranslationRepository(
      [{ kind: "collection", collection: "pages", id: "1" }],
      LOCALES
    );
    const read = vi.fn(() => repository.getCollectionStatus("pages"));
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={new QueryClient()}>
        <TranslationRepositoryProvider repository={repository}>
          {children}
        </TranslationRepositoryProvider>
      </QueryClientProvider>
    );
    const { result } = renderHook(
      () => ({
        status: useQuery({ queryKey: translationKeys.collection("pages"), queryFn: read }),
        retry: useRetryCollectionTranslations(),
      }),
      { wrapper }
    );
    return { repository, result, read };
  };

  it("after it succeeds", async () => {
    const { result, read } = retrySetup();
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));

    await act(() => result.current.retry.mutateAsync("pages"));

    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  });

  it("after it fails", async () => {
    const { repository, result, read } = retrySetup();
    vi.spyOn(repository, "retryCollection").mockRejectedValue(
      new ApiRequestError("server", "This runner cannot retry.", { status: 501 })
    );
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));

    const failure = await act(() => rejectionOf(() => result.current.retry.mutateAsync("pages")));

    expect(failure).toMatchObject({ status: 501 });
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  });
});
