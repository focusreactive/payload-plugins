// @vitest-environment jsdom
import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TranslationRepositoryProvider } from "../api/TranslationRepositoryContext.js";
import { useDocumentTranslationState } from "../queries/useDocumentTranslationState.js";
import { useListTranslationState } from "../queries/useListTranslationState.js";
import { InMemoryTranslationRepository } from "./InMemoryTranslationRepository.fixture.js";

afterEach(() => {
  focusManager.setFocused(undefined);
});

describe("the document read when the tab regains focus", () => {
  it("reads again, while other reads keep the app's rule of not refetching on focus", async () => {
    const repository = new InMemoryTranslationRepository(
      [{ kind: "collection", collection: "pages", id: "1" }],
      {
        source: "en",
        targets: ["de"],
      }
    );
    const documentRead = vi.spyOn(repository, "getDocumentState");
    const listRead = vi.spyOn(repository, "getListState");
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
    renderHook(
      () => {
        useDocumentTranslationState({ kind: "collection", collection: "pages", id: "1" });
        useListTranslationState({ collection: "pages", ids: ["1"] });
      },
      { wrapper }
    );
    await waitFor(() => expect(documentRead).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(listRead).toHaveBeenCalledTimes(1));

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    await waitFor(() => expect(documentRead).toHaveBeenCalledTimes(2));
    expect(listRead).toHaveBeenCalledTimes(1);
  });
});
