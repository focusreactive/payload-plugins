// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { describe, expect, it, vi } from "vitest";

import { CollectionDocumentsProvider } from "../api/CollectionDocumentsContext.js";
import { useDocumentTitles } from "../queries/useDocumentTitles.js";
import { InMemoryCollectionDocumentsRepository } from "./InMemoryCollectionDocumentsRepository.fixture.js";

const DOCUMENTS = {
  pages: [
    { id: "1", title: "Summer" },
    { id: "2", title: null },
  ],
};

function setup() {
  const repository = new InMemoryCollectionDocumentsRepository(DOCUMENTS, 500);
  const titles = vi.spyOn(repository, "titles");
  const wrapper = ({ children }: PropsWithChildren) => (
    <CollectionDocumentsProvider repository={repository}>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        {children}
      </QueryClientProvider>
    </CollectionDocumentsProvider>
  );
  return { titles, wrapper };
}

describe("the titles of documents in a locale", () => {
  it("reads one title per id, asking for the title field in the locale", async () => {
    const { titles, wrapper } = setup();

    const { result } = renderHook(
      () =>
        useDocumentTitles({
          collection: "pages",
          ids: ["1", "2"],
          locale: "en",
          titleField: "title",
        }),
      { wrapper }
    );

    await waitFor(() => expect(result.current.get("1")).toBe("Summer"));
    expect(result.current.get("2")).toBeNull();
    expect(titles).toHaveBeenCalledWith({
      collection: "pages",
      ids: ["1", "2"],
      locale: "en",
      titleField: "title",
    });
  });

  it("reads nothing when the collection's title is its id, or there is no title field", async () => {
    const { titles, wrapper } = setup();

    renderHook(
      () => ({
        byId: useDocumentTitles({
          collection: "pages",
          ids: ["1"],
          locale: "en",
          titleField: "id",
        }),
        none: useDocumentTitles({
          collection: "pages",
          ids: ["1"],
          locale: "en",
          titleField: undefined,
        }),
      }),
      { wrapper }
    );

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(titles).not.toHaveBeenCalled();
  });

  it("reads nothing for no ids", async () => {
    const { titles, wrapper } = setup();

    renderHook(
      () => useDocumentTitles({ collection: "pages", ids: [], locale: "en", titleField: "title" }),
      { wrapper }
    );

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(titles).not.toHaveBeenCalled();
  });

  it("is empty while the read fails", async () => {
    const { titles, wrapper } = setup();
    titles.mockRejectedValue(new Error("down"));

    const { result } = renderHook(
      () =>
        useDocumentTitles({ collection: "pages", ids: ["1"], locale: "en", titleField: "title" }),
      { wrapper }
    );

    await waitFor(() => expect(titles).toHaveBeenCalled());
    expect(result.current.size).toBe(0);
  });
});
