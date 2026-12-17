// @vitest-environment jsdom
import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TranslationRepositoryProvider } from "../api/TranslationRepositoryContext";
import { useDocumentTranslationState } from "../queries/useDocumentTranslationState";
import { useListTranslationState } from "../queries/useListTranslationState";
import { useSelectionListState } from "../queries/useSelectionListState";
import { InMemoryTranslationRepository } from "./InMemoryTranslationRepository.fixture";

afterEach(() => {
  focusManager.setFocused(undefined);
});

function setup() {
  const repository = new InMemoryTranslationRepository(
    [{ kind: "collection", collection: "pages", id: "1" }],
    {
      source: "en",
      targets: ["de"],
    }
  );
  const client = new QueryClient({
    defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 30_000 } },
  });
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>
      <TranslationRepositoryProvider repository={repository}>
        {children}
      </TranslationRepositoryProvider>
    </QueryClientProvider>
  );
  return { repository, wrapper };
}

const regainFocus = () =>
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });

describe("the reads when the tab regains focus", () => {
  it("reads the document and the list again, as the app's rule of not refetching does not hold for them", async () => {
    const { repository, wrapper } = setup();
    const documentRead = vi.spyOn(repository, "getDocumentState");
    const listRead = vi.spyOn(repository, "getListState");
    renderHook(
      () => {
        useDocumentTranslationState({ kind: "collection", collection: "pages", id: "1" });
        useListTranslationState({ collection: "pages", ids: ["1"] });
      },
      { wrapper }
    );
    await waitFor(() => expect(documentRead).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(listRead).toHaveBeenCalledTimes(1));

    regainFocus();

    await waitFor(() => expect(documentRead).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(listRead).toHaveBeenCalledTimes(2));
  });

  it("reads the bulk selection again", async () => {
    const { repository, wrapper } = setup();
    const listRead = vi.spyOn(repository, "getListState");
    renderHook(() => useSelectionListState("pages", ["1"], false), { wrapper });
    await waitFor(() => expect(listRead).toHaveBeenCalledTimes(1));

    regainFocus();

    await waitFor(() => expect(listRead).toHaveBeenCalledTimes(2));
  });

  it("sends no request for a list with no ids", async () => {
    const { repository, wrapper } = setup();
    const listRead = vi.spyOn(repository, "getListState");
    renderHook(() => useListTranslationState({ collection: "pages", ids: [] }), { wrapper });

    regainFocus();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(listRead).not.toHaveBeenCalled();
  });
});
